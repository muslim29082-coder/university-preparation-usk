"use client";
import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase";
import css from "./HomeHub.module.css";

export const collection = [
  [
    5027,
    "خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ",
    "ผู้ที่ดีที่สุดในหมู่พวกท่าน คือผู้ที่เรียนอัลกุรอานและสอนผู้อื่น",
    "The best of you learn the Qur’an and teach it to others.",
    "ลองทบทวนหนึ่งอายะฮ์กับเพื่อน แล้วตรวจคำอ่านกับครู",
    "Review a verse with a friend and check your recitation with a teacher.",
  ],
  [
    6021,
    "كُلُّ مَعْرُوفٍ صَدَقَةٌ",
    "ทุกความดีคือการบริจาคทาน",
    "Every good deed counts as charity.",
    "วันนี้มีใครที่เราช่วยได้ด้วยเวลาสักห้านาทีบ้าง",
    "Who could use five minutes of your help today?",
  ],
  [
    6018,
    "وَمَنْ كَانَ يُؤْمِنُ بِاللَّهِ وَالْيَوْمِ الآخِرِ فَلْيَقُلْ خَيْرًا أَوْ لِيَصْمُتْ",
    "ผู้ที่ศรัทธาต่ออัลลอฮ์และวันสุดท้าย จงพูดสิ่งที่ดีหรือนิ่งเสีย",
    "Whoever believes in Allah and the Last Day should speak good or remain silent.",
    "ก่อนส่งข้อความ ลองอ่านอีกครั้งว่าคำพูดของเราจะเป็นประโยชน์อย่างไร",
    "Before sending a message, read it again and consider how it will help.",
  ],
  [
    3559,
    "إِنَّ مِنْ خِيَارِكُمْ أَحْسَنَكُمْ أَخْلَاقًا",
    "ผู้ที่มีมารยาทงดงามที่สุดอยู่ในหมู่ผู้ที่ดีที่สุดของพวกท่าน",
    "Those with the finest character are among the best of you.",
    "วันนี้ลองฟังเพื่อนที่เห็นต่างจนจบก่อนตอบ",
    "Let someone who disagrees with you finish speaking before you reply.",
  ],
  [
    6464,
    "وَأَنَّ أَحَبَّ الأَعْمَالِ أَدْوَمُهَا إِلَى اللَّهِ، وَإِنْ قَلَّ",
    "การงานที่อัลลอฮ์ทรงรักที่สุดคือการงานที่ทำสม่ำเสมอ แม้จะเล็กน้อย",
    "Allah loves steady deeds most, even when they are small.",
    "เลือกความดีเล็ก ๆ สักอย่างที่ทำต่อเนื่องได้ทุกวัน",
    "Choose one small good deed you can keep doing every day.",
  ],
  [
    6116,
    "لَا تَغْضَبْ",
    "อย่าโกรธ",
    "Do not give in to anger.",
    "เมื่อเริ่มโกรธ ลองหยุดสักครู่ก่อนตอบ",
    "When anger rises, pause before responding.",
  ],
  [
    3461,
    "بَلِّغُوا عَنِّي وَلَوْ آيَةً",
    "จงถ่ายทอดจากฉัน แม้เพียงหนึ่งอายะฮ์",
    "Pass on my teaching, even a single verse.",
    "ก่อนแบ่งปันความรู้ ลองตรวจสอบแหล่งที่มาและบริบท",
    "Check the source and context before sharing a teaching.",
  ],
].map(([id, ar, th, en, idea, tip]) => ({
  id: Number(id),
  ar: String(ar),
  th: String(th),
  en: String(en),
  idea: String(idea),
  tip: String(tip),
}));
export function today() {
  return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
}
export function reading(day: string, id?: number) {
  const n = Math.round((Date.parse(day) - Date.parse("2026-12-24")) / 86400000);
  return (
    collection.find((h) => h.id === id) ||
    collection[
      ((n % collection.length) + collection.length) % collection.length
    ]
  );
}
export function Source({ id }: { id: number }) {
  return (
    <a
      className={css.source}
      href={"https://sunnah.com/bukhari:" + id}
      target="_blank"
      rel="noreferrer"
    >
      Sahih al-Bukhari {id} ↗
    </a>
  );
}
export function Schedule() {
  const [day, setDay] = useState(today),
    [num, choose] = useState(0),
    [msg, say] = useState(""),
    [busy, lock] = useState(false);
  useEffect(() => {
    if (!day) return;
    let live = true;
    lock(true);
    say("Loading…");
    createClient()
      .from("insan_hadith_days")
      .select("number")
      .eq("day", day)
      .maybeSingle()
      .then(({ data, error }) => {
        if (live) {
          lock(false);
          choose(data?.number || 0);
          say(error ? "Schedule unavailable" : "");
        }
      });
    return () => {
      live = false;
    };
  }, [day]);
  const h = reading(day || today(), num);
  return (
    <div className={"panel " + css.schedule}>
      <h2>Daily Hadith</h2>
      <p>
        Choose a passage for the INSAN home page. Dates follow Bangkok time.
        Check the source and translation with a qualified reviewer before
        scheduling.
      </p>
      <label>
        Date
        <input
          type="date"
          value={day}
          disabled={busy}
          onChange={(e) => setDay(e.target.value)}
        />
      </label>
      <label>
        Passage
        <select
          value={num}
          disabled={busy}
          onChange={(e) => {
            choose(Number(e.target.value));
            say("");
          }}
        >
          <option value={0}>Automatic rotation</option>
          {collection.map((x) => (
            <option key={x.id} value={x.id}>
              {x.id} · {x.th}
            </option>
          ))}
        </select>
      </label>
      <Source id={h.id} />
      <p dir="rtl" lang="ar" className={css.ar}>
        {h.ar}
      </p>
      <p>{h.th}</p>
      <p>{h.en}</p>
      <button
        disabled={!day || busy}
        onClick={async () => {
          lock(true);
          const table = createClient().from("insan_hadith_days");
          const { error } = await (num
            ? table.upsert({ day, number: num })
            : table.delete().eq("day", day));
          lock(false);
          say(
            error
              ? "Unable to save. Check your permissions."
              : "Saved for " + day,
          );
        }}
      >
        Save schedule
      </button>
      <p role="status">{msg}</p>
    </div>
  );
}
