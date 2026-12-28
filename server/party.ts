/**
 * Party: sammelt die Ergebnisse aller Spiele für den Rückblick.
 * Jede Party ist eine Datei in .up-data/partys/ und bleibt auch nach dem Ende gespeichert.
 */

import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { placeOf, type FinaleCard } from '../sdk/finale';
import { strokesToSvg } from '../sdk/draw';
import type { PartyItem, PartyPerson, PartyState, PartyTitle, PartyTv, Souvenir } from '../sdk/party';
import type { Avatar, PlayerInfo, RankingEntry } from '../sdk/types';
import { DATA_DIR, TIME_SCALE } from './config';

const DIR = path.join(DATA_DIR, 'partys');
/** So lange nach dem letzten Spiel gehört ein neues Spiel noch zur selben Party */
export const PARTY_GAP_MS = 6 * 3600_000;
const TEST = TIME_SCALE !== 1; // Tests schreiben nichts

interface Person {
  id: string;
  name: string;
  avatar: Avatar;
  color: string;
  /** Kennung des Handys: erkennt Leute wieder, auch mit neuem Namen (geht nie an andere Geräte) */
  device?: string;
}

interface PartyData {
  id: string;
  room: string;
  startedAt: number;
  lastAt: number;
  endedAt: number | null;
  people: Person[];
  games: { gameId: string; at: number; coop: boolean; places: Record<string, number>; cards: FinaleCard[] }[];
  olympia: { at: number; winners: string[] }[];
  /** Galerie; Bilder liegen als <id>.svg im Ordner der Party */
  items: PartyItem[];
}

export interface PartyMember {
  info: PlayerInfo;
  device?: string;
  photo?: { buf: Buffer; type: string };
}

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export class Party {
  /** Spieler-ID → Person (nur für diese Sitzung) */
  private links = new Map<string, string>();
  private photos = new Map<string, { buf: Buffer; type: string }>();
  private pics = new Map<string, string>();

  private constructor(private data: PartyData) {}

  static create(room: string): Party {
    const now = Date.now();
    const id = `${new Date(now).toISOString().slice(0, 16).replace(/[-:]/g, '')}-${room}-${randomUUID().slice(0, 4)}`;
    return new Party({ id, room, startedAt: now, lastAt: now, endedAt: null, people: [], games: [], olympia: [], items: [] });
  }

  /** Letzte Party dieses Raums, falls sie nicht zu lange her ist (nach einem Neustart) */
  static load(room: string): Party | null {
    if (TEST) return null;
    try {
      const file = fs.readdirSync(DIR).filter((f) => f.endsWith('.json') && f.includes(`-${room}-`)).sort().at(-1);
      if (!file) return null;
      const party = new Party({ items: [], ...JSON.parse(fs.readFileSync(path.join(DIR, file), 'utf8')) }); // items: seit 0.83
      if (party.expired) return null;
      for (const p of party.data.people) {
        if (p.avatar.kind !== 'photo') continue;
        try {
          party.photos.set(p.id, { buf: fs.readFileSync(party.photoFile(p.id)), type: 'image/jpeg' });
        } catch {
          p.avatar = { kind: 'animal', animal: 'panda' };
        }
      }
      return party;
    } catch {
      return null;
    }
  }

  get expired() {
    return Date.now() - this.data.lastAt > PARTY_GAP_MS;
  }

  /** Wurde das Spiel in dieser Party schon zu Ende gespielt? */
  played(gameId: string) {
    return this.data.games.some((g) => g.gameId === gameId);
  }

  get ended() {
    return this.data.endedAt !== null;
  }

  private get dir() {
    return path.join(DIR, this.data.id);
  }

  private photoFile(person: string) {
    return path.join(this.dir, `${person}.jpg`);
  }

  private save() {
    if (TEST) return;
    try {
      fs.mkdirSync(DIR, { recursive: true });
      // erst daneben schreiben, dann umbenennen: ein Absturz hinterlässt keine halbe Datei
      const file = `${this.dir}.json`;
      fs.writeFileSync(`${file}.neu`, JSON.stringify(this.data));
      fs.renameSync(`${file}.neu`, file);
    } catch { /* dann nur für diese Sitzung */ }
  }

  /** Spieler einer Person zuordnen: zuerst über das Handy, sonst über den Namen. `taken` = Spieler, die gerade verbunden sind */
  link(m: PartyMember, taken: (playerId: string) => boolean, create = false) {
    let person = this.data.people.find((p) => p.id === this.links.get(m.info.id));
    if (!person) {
      const free = (p: Person) => ![...this.links].some(([playerId, id]) => id === p.id && playerId !== m.info.id && taken(playerId));
      person = this.data.people.find((p) => m.device && p.device === m.device && free(p))
        ?? this.data.people.find((p) => sameName(p.name, m.info.name) && free(p));
    }
    if (!person) {
      if (!create) return;
      person = { id: `p${this.data.people.length + 1}`, name: '', avatar: m.info.avatar, color: '' };
      this.data.people.push(person);
    }
    this.links.set(m.info.id, person.id);
    this.refresh(person, m);
    return person;
  }

  /** Name, Bild und Farbe übernehmen, damit sie auch stimmen, wenn jemand geht */
  private refresh(person: Person, { info, device, photo }: PartyMember) {
    person.name = info.name;
    person.color = info.color;
    person.device = device ?? person.device;
    person.avatar = info.avatar;
    if (info.avatar.kind !== 'photo' || !photo || this.photos.get(person.id)?.buf === photo.buf) return;
    this.photos.set(person.id, photo);
    if (TEST) return;
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      fs.writeFileSync(this.photoFile(person.id), photo.buf);
    } catch { /* egal */ }
  }

  /** Beendetes Spiel eintragen, liefert dessen Nummer in der Party */
  addGame(gameId: string, ranking: RankingEntry[], cards: FinaleCard[], coop: boolean, members: PartyMember[], taken: (playerId: string) => boolean) {
    const places: Record<string, number> = {};
    const personOf: Record<string, string> = {};
    for (const m of members) {
      const entry = ranking.find((r) => r.playerId === m.info.id);
      if (!entry) continue;
      const { id } = this.link(m, taken, true)!;
      personOf[m.info.id] = id;
      places[id] = Math.min(places[id] ?? Infinity, placeOf(ranking, entry.score));
    }
    const own = cards.filter((c) => personOf[c.playerId]).map((c) => ({ ...c, playerId: personOf[c.playerId] }));
    this.data.games.push({ gameId, at: Date.now(), coop, places, cards: own });
    this.data.lastAt = Date.now();
    this.save();
    return this.data.games.length - 1;
  }

  /** Bilder und Antworten eines Spiels in die Galerie legen */
  addSouvenirs(game: number, list: Souvenir[]) {
    const { gameId, at } = this.data.games[game];
    const key = (playerId: string) => this.links.get(playerId) ?? playerId;
    for (const s of list) {
      const by = this.links.get(s.by);
      if (!by || (s.kind === 'pic' && !s.strokes.length)) continue; // Bots und leere Blätter
      const item: PartyItem = { id: randomUUID().slice(0, 8), gameId, at, kind: s.kind, by, text: s.text, hearts: [...new Set((s.hearts ?? []).map(key))] };
      if (s.kind === 'pic') {
        const sub = s.sub && this.links.get(s.sub.by);
        if (sub) item.sub = { text: s.sub!.text, by: sub };
        this.savePic(item.id, strokesToSvg(s.strokes));
      } else {
        item.prompt = s.prompt;
        item.fooled = s.fooled;
      }
      this.data.items.push(item);
    }
    this.save();
  }

  private picFile(id: string) {
    return path.join(this.dir, `${id}.svg`);
  }

  private savePic(id: string, svg: string) {
    this.pics.set(id, svg);
    if (TEST) return;
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      fs.writeFileSync(this.picFile(id), svg);
    } catch { /* dann nur für diese Sitzung */ }
  }

  /** Bild als SVG */
  pic(id: string): string | undefined {
    if (!this.has(id)) return undefined;
    const known = this.pics.get(id);
    if (known) return known;
    try {
      const svg = fs.readFileSync(this.picFile(id), 'utf8');
      this.pics.set(id, svg);
      return svg;
    } catch {
      return undefined;
    }
  }

  has(id: string) {
    return this.data.items.some((i) => i.id === id);
  }

  /** Herz geben oder zurücknehmen, nicht für Eigenes */
  heart(id: string, playerId: string, on: boolean) {
    const item = this.data.items.find((i) => i.id === id);
    const who = this.links.get(playerId) ?? playerId;
    if (!item || item.by === who || item.hearts.includes(who) === on) return;
    item.hearts = on ? [...item.hearts, who] : item.hearts.filter((x) => x !== who);
    this.save();
  }

  removeItem(id: string) {
    if (!this.has(id)) return;
    this.data.items = this.data.items.filter((i) => i.id !== id);
    this.pics.delete(id);
    if (!TEST) fs.rmSync(this.picFile(id), { force: true });
    this.save();
  }

  addOlympia(playerIds: string[]) {
    const winners = [...new Set(playerIds.flatMap((id) => this.links.get(id) ?? []))];
    if (!winners.length) return;
    this.data.olympia.push({ at: Date.now(), winners });
    this.save();
  }

  end() {
    this.data.endedAt = Date.now();
    this.save();
  }

  /** Ganze Party löschen, auch vom Rechner */
  remove() {
    if (TEST) return;
    fs.rmSync(`${this.dir}.json`, { force: true });
    fs.rmSync(this.dir, { recursive: true, force: true });
  }

  /** Fotos wurden im Raum ausgeschaltet */
  dropPhotos() {
    this.photos.clear();
    for (const p of this.data.people) {
      if (p.avatar.kind === 'photo') p.avatar = { kind: 'animal', animal: 'panda' };
      if (!TEST) fs.rmSync(this.photoFile(p.id), { force: true });
    }
    this.save();
  }

  photo(person: string) {
    return this.photos.get(person);
  }

  /** Stand für Fernseher und Handys; `members` = wer gerade im Raum ist */
  state(members: PartyMember[], tv: PartyTv | null, showAt: number | null): PartyState {
    const persons: Record<string, string> = {};
    for (const m of members) {
      const person = this.data.people.find((p) => p.id === this.links.get(m.info.id));
      if (!person) continue;
      persons[m.info.id] = person.id;
      this.refresh(person, m);
    }
    const here = new Set(Object.values(persons));
    const people = this.data.people.map((p): PartyPerson => {
      const places = this.data.games.flatMap((g) => (p.id in g.places ? [g.coop ? 0 : g.places[p.id]] : []));
      const count = (place: number) => places.filter((x) => x === place).length;
      return {
        id: p.id, name: p.name, avatar: p.avatar, color: p.color, place: 0,
        wins: count(1), second: count(2), third: count(3), played: places.length,
        olympia: this.data.olympia.filter((o) => o.winners.includes(p.id)).length, here: here.has(p.id),
      };
    });
    // Siege zählen, bei Gleichstand zweite, dann dritte Plätze
    const order = (a: PartyPerson, b: PartyPerson) => b.wins - a.wins || b.second - a.second || b.third - a.third;
    for (const p of people) p.place = people.filter((q) => order(q, p) < 0).length + 1;
    people.sort((a, b) => a.place - b.place || a.name.localeCompare(b.name));
    const loved = (i: PartyItem) => i.hearts.length + (i.fooled ?? 0);
    return {
      people, persons, tv, showAt, ended: this.ended,
      games: this.data.games.map(({ gameId, at, coop, places }) => ({ gameId, at, coop, places })),
      items: [...this.data.items].sort((a, b) => loved(b) - loved(a)),
      cards: this.data.games.flatMap((g) => g.cards.map((c) => ({ gameId: g.gameId, id: c.id, person: c.playerId, vars: c.vars }))),
      titles: this.titles(people),
    };
  }

  /**
   * Titel über mehrere Spiele. Es gewinnt der höchste Wert, bei Gleichstand, wer weniger Titel hat, dann der bessere Platz.
   * Was es nicht gab (oder nur ein einziges Mal, wo erst Wiederholung zählt), entfällt.
   */
  private titles(people: PartyPerson[]): PartyTitle[] {
    const out: PartyTitle[] = [];
    const { items } = this.data;
    const games = this.data.games.filter((g) => !g.coop);
    if (this.data.games.length < 2) return out;
    const has = (id: string) => out.filter((t) => t.person === id).length;
    const rank = (id: string) => people.findIndex((p) => p.id === id);
    const give = (list: PartyTitle[], min: number) => {
      const best = list.filter((t) => t.n >= min).sort((a, b) => b.n - a.n || has(a.person) - has(b.person) || rank(a.person) - rank(b.person))[0];
      if (best) out.push(best);
    };
    const each = (id: PartyTitle['id'], count: (p: string) => number) => people.map((p): PartyTitle => ({ id, person: p.id, n: count(p.id) }));

    give(each('serie', (p) => {
      let run = 0, best = 0;
      for (const g of games) if (p in g.places) best = Math.max(best, (run = g.places[p] === 1 ? run + 1 : 0));
      return best;
    }), 2);
    give(each('allrounder', (p) => new Set(games.filter((g) => g.places[p] === 1).map((g) => g.gameId)).size), 2);
    give(each('zweiter', (p) => games.filter((g) => g.places[p] === 2).length), 2);

    // Comeback: Letzter in einem Spiel, Sieger im nächsten eigenen
    give(people.flatMap(({ id }) => {
      const own = games.filter((g) => id in g.places);
      return own.slice(1).flatMap((g, i): PartyTitle[] => {
        const before = own[i];
        const last = Math.max(...Object.values(before.places));
        return g.places[id] === 1 && last > 1 && before.places[id] === last ? [{ id: 'comeback', person: id, n: last, games: [before.gameId, g.gameId] }] : [];
      });
    }), 2);
    give(each('hofmaler', (p) => items.filter((i) => i.kind === 'pic' && i.by === p).reduce((sum, i) => sum + i.hearts.length, 0)), 1);
    give(each('sammler', (p) => this.data.games.reduce((sum, g) => sum + g.cards.filter((c) => c.playerId === p).length, 0)), 2);

    // Lieblingsgegner: am häufigsten direkt nebeneinander gelandet
    const pairs = new Map<string, PartyTitle>();
    for (const g of games) {
      const steps = [...new Set(Object.values(g.places))].sort((a, b) => a - b);
      const step = (id: string) => steps.indexOf(g.places[id]);
      const ids = people.map((p) => p.id).filter((id) => id in g.places);
      ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => {
        if (Math.abs(step(a) - step(b)) > 1) return;
        const pair = pairs.get(`${a}|${b}`) ?? { id: 'gegner' as const, person: a, other: b, n: 0 };
        pair.n++;
        pairs.set(`${a}|${b}`, pair);
      }));
    }
    // zu zweit landet man immer nebeneinander
    if (people.length > 2) give([...pairs.values()], 2);
    return out;
  }
}
