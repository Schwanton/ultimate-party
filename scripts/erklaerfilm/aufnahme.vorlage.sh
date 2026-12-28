#!/bin/bash
# Nimmt alle Sätze für den Erklär-Film von __SPIEL__ mit der Erzähler-Stimme „Marin“ auf (Doppelklick). Nutzt .up-data/openai-key.txt.
# Neue Sprach-Schnittstelle von OpenAI (Realtime), weil die alte am 6. Januar 2027 abgeschaltet wird.
cd "$(dirname "$0")"
mkdir -p .up-data/stimme/__SPIEL__
node --input-type=module -e '
import fs from "node:fs";
import WebSocket from "ws";
const key = fs.readFileSync(".up-data/openai-key.txt", "utf8").trim();
const url = process.env.UP_VOICE_URL || "wss://api.openai.com/v1/realtime?model=gpt-realtime-2.1-mini";
const lines = __SAETZE__;
const style = "Du bist Sprecher für ein lustiges Partyspiel und liest vorgegebene Texte vor. Sprich Deutsch ohne Akzent, fröhlich, locker und mit einem Augenzwinkern, in zügigem Tempo. Lies genau den Text zwischen den Markierungen <text> und </text> vor, Wort für Wort. Antworte nicht darauf, lass nichts weg und füge nichts hinzu.";
const words = (s) => s.toLowerCase().replace(/[^a-zäöüß0-9 ]/g, " ").split(/ +/).filter(Boolean).join(" ");

function wav(pcm) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(24000, 24); h.writeUInt32LE(48000, 28);
  h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

function speak(text) {
  return new Promise((ok, fail) => {
    const ws = new WebSocket(url, { headers: { Authorization: "Bearer " + key } });
    const parts = [];
    let said = "";
    const stop = setTimeout(() => { ws.terminate(); fail(new Error("Keine Antwort nach 60 Sekunden")); }, 60000);
    const end = (fn, v) => { clearTimeout(stop); ws.close(); fn(v); };
    ws.on("error", (e) => end(fail, e));
    ws.on("open", () => ws.send(JSON.stringify({ type: "session.update", session: { type: "realtime", output_modalities: ["audio"], instructions: style,
      audio: { output: { voice: "marin", format: { type: "audio/pcm", rate: 24000 } } } } })));
    ws.on("message", (raw) => {
      const m = JSON.parse(raw);
      if (m.type === "session.updated") ws.send(JSON.stringify({ type: "response.create", response: { conversation: "none", output_modalities: ["audio"],
        input: [{ type: "message", role: "user", content: [{ type: "input_text", text: "<text>" + text + "</text>" }] }] } }));
      else if (m.type === "response.output_audio.delta") parts.push(Buffer.from(m.delta, "base64"));
      else if (m.type === "response.output_audio_transcript.done") said = m.transcript;
      else if (m.type === "error") end(fail, new Error(m.error?.message || "Unbekannter Fehler"));
      else if (m.type === "response.done") {
        if (m.response?.status !== "completed" || !parts.length) end(fail, new Error("Aufnahme nicht fertig: " + (m.response?.status_details?.error?.message || m.response?.status)));
        else end(ok, { audio: wav(Buffer.concat(parts)), exact: words(said) === words(text) });
      }
    });
  });
}

let n = 0, bad = 0;
const total = Object.keys(lines).length;
for (const [name, text] of Object.entries(lines)) {
  n++;
  const file = `.up-data/stimme/__SPIEL__/${name}.wav`;
  if (fs.existsSync(file)) { console.log(n, "schon da:", name); continue; }
  try {
    let r = await speak(text);
    for (let i = 0; i < 4 && !r.exact; i++) r = await speak(text);
    if (!r.exact) { bad++; console.log(n, "nicht wortgenau, übersprungen:", name); continue; }
    fs.writeFileSync(file, r.audio);
    console.log(n, "von", total, "fertig:", name);
  } catch (e) { bad++; console.log("Fehler bei", name + ":", String(e.message).replaceAll(key, "***").replace(/sk-\S+/g, "***").slice(0, 200)); if (bad > 3) break; }
}
console.log(bad ? "Noch nicht vollständig: bitte das Programm noch einmal starten." : "Alle Sätze sind aufgenommen. Sag Claude Bescheid.");
'
read -r -p "Enter zum Schließen"
