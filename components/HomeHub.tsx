"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useTheme } from "./ThemeProvider";
import { Icon } from "./Icons";
import css from "./HomeHub.module.css";

const spaces = [
  {
    name: "IMBA",
    tag: "Learn & Grow",
    palette: ["#eaf6ff", "#c0e3ff", "#82bef3", "#438be0", "#214da2"],
    th: "เตรียมสัมภาษณ์เข้า USK วางแผนอ่านหนังสือ และติดตามงานของคุณ",
    en: "Prepare for your USK interview, plan study sessions and track your tasks.",
  },
  {
    name: "RABBANI",
    tag: "Faith & Character",
    palette: ["#e6faf0", "#a6e8cd", "#60c4a1", "#209378", "#075747"],
    th: "ทบทวนอัลกุรอาน เรียนรู้ศาสนา และบันทึกการพัฒนาตนเอง",
    en: "Review the Qur’an, study Islam and reflect on your personal growth.",
    plans: [
      [
        "ตารางท่องจำและทบทวน",
        "บทเรียนพร้อมแหล่งอ้างอิงและผู้ตรวจทาน",
        "บันทึกมุหาสะบะห์ส่วนตัว",
      ],
      [
        "Memorisation and review schedule",
        "Lessons with sources and reviewers",
        "Private reflection journal",
      ],
    ],
  },
  {
    name: "BTM",
    tag: "Finance & Responsibility",
    palette: ["#fff8df", "#ffe49c", "#f8bf54", "#dd862b", "#92420e"],
    th: "ฝึกวางแผนออมเงิน จดรายรับรายจ่าย และเรียนรู้การเงินอิสลาม",
    en: "Set savings goals, track daily spending and explore Islamic finance.",
    plans: [
      ["สมุดรายรับรายจ่ายส่วนตัว", "เป้าหมายเงินออม", "บทเรียนเรื่องซะกาตและริบา"],
      [
        "Personal spending journal",
        "Savings goals",
        "Lessons on zakat and riba",
      ],
    ],
  },
];
function Landscape({ index }: { index: number }) {
  const [sky, haze, far, near, ink] = spaces[index].palette;
  return (
    <svg
      className={css.scene}
      preserveAspectRatio="xMidYMid slice"
      viewBox="0 0 360 190"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={"sky" + index} x2="0" y2="1">
          <stop stopColor={sky} />
          <stop offset="1" stopColor={haze} />
        </linearGradient>
      </defs>
      <path fill={"url(#sky" + index + ")"} d="M0 0H360V190H0Z" />
      <circle cx="253" cy="82" r="43" fill="#fffdf1" />
      <path
        fill="white"
        opacity=".8"
        d="M27 85q9-10 27-9 16-28 42-4 22-3 29 13ZM270 101q13-13 26-9 17-29 39-4 17-1 25 13Z"
      />
      <path fill={far} d="M0 113Q65 95 147 132T360 100V190H0Z" />
      <path fill={near} d="M0 127Q70 161 165 141T360 133V190H0Z" />
      <path
        stroke={ink}
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
        d="M124 42q6 0 9 5 2-6 9-8M101 51q4 0 7 4 2-4 7-5"
      />
      {index === 0 ? (
        <g>
          <path fill={ink} d="M114 158V98H246V158Z" />
          <path
            fill={sky}
            d="M121 101H239V108H121ZM115 147H245V153H115ZM108 154H252V160H108Z"
          />
          {[126, 148, 170, 192, 214].map((x) => (
            <g key={x}>
              <path fill="white" d={`M${x} 108h12v39h-12Z`} />
              <path fill={haze} d={`M${x + 8} 108h4v39h-4Z`} />
            </g>
          ))}
          <path fill={ink} d="M180 58L103 96V102H257V96Z" />
          <path fill={far} d="M180 67L124 94H236Z" />
          <circle cx="180" cy="83" r="7" fill="white" />
        </g>
      ) : index === 1 ? (
        <g>
          {[111, 249].map((x) => (
            <g key={x} transform={`translate(${x} 74)`}>
              <path fill={sky} d="M-6 9H6V87H-6Z" />
              <path fill={ink} d="M0-17L-8 7H8ZM-10 17H10V22H-10Z" />
            </g>
          ))}
          <path
            fill={ink}
            d="M137 112C129 77 165 78 180 48C195 78 231 77 223 112Z"
          />
          <path fill={near} d="M147 111Q140 91 180 57Q159 90 165 111Z" />
          <path fill={ink} d="M185 32a9 9 0 1 0 5 10 8 8 0 0 1-5-10" />
          <path fill={sky} d="M125 108H235V165H125Z" />
          {[148, 180, 212].map((x) => (
            <path
              key={x}
              fill={ink}
              d={`M${x - 11} 164v-25q0-11 11-18 11 7 11 18v25Z`}
            />
          ))}
        </g>
      ) : (
        <g>
          <path
            stroke="#20604b"
            strokeWidth="5"
            fill="none"
            d="M178 140Q184 87 165 67M179 108L207 82"
          />
          <path fill="#14795d" d="M178 90Q130 94 124 44Q174 43 178 90Z" />
          <path fill="#379e70" d="M181 102Q188 57 236 62Q226 105 181 102Z" />
          {[0, 1, 2, 3].map((i) => (
            <rect
              key={i}
              x={137 + (i % 2) * 4}
              y={113 + i * 12}
              width="83"
              height="13"
              rx="6"
              stroke={ink}
              strokeWidth="2"
              fill={i % 2 ? far : haze}
            />
          ))}
          <circle
            cx="228"
            cy="138"
            r="25"
            fill={far}
            stroke={ink}
            strokeWidth="3"
          />
          <circle cx="228" cy="138" r="19" fill={haze} />
          <path fill={near} d="M228 124l9 14-9 14-9-14Z" />
        </g>
      )}
      {[68, 87, 275, 294].map((x, i) => (
        <g key={x} fill={ink}>
          <rect x={x - 2} y="137" width="4" height="35" />
          <ellipse cx={x} cy={i % 2 ? 135 : 123} rx="11" ry={i % 2 ? 18 : 27} />
        </g>
      ))}
      <path fill={ink} d="M0 145Q52 129 132 162T360 143V190H0Z" />
      <path fill={near} d="M0 178Q59 201 174 169T360 162V190H0Z" />
      <path
        fill={ink}
        opacity=".65"
        d="M0 173Q104 151 203 177T360 174V190H0Z"
      />
    </svg>
  );
}
export default function HomeHub() {
  const [en, set] = useState(false);
  useEffect(() => {
    try {
      set(localStorage.getItem("insan-lang") === "en");
    } catch {}
  }, []);
  const { theme, toggleTheme } = useTheme();
  return (
    <main className={css.home} lang={en ? "en" : "th"}>
      <header>
        <div>
          <strong>
            <svg viewBox="0 0 40 40" width="40" aria-hidden="true">
              <rect width="40" height="40" rx="13" fill="#096b60" />
              <circle cx="20" cy="11" r="4" fill="white" />
              <path fill="#9cf4ce" d="M7 15Q20 15 19 32Q7 30 7 15" />
              <path fill="white" d="M33 15Q20 15 21 32Q33 30 33 15" />
            </svg>
            INSAN
          </strong>
          <button
            onClick={() => {
              set(!en);
              try {
                localStorage.setItem("insan-lang", en ? "th" : "en");
              } catch {}
            }}
          >
            {en ? "ไทย" : "English"}
          </button>
          <button
            aria-label={en ? "Switch theme" : "สลับโหมดสี"}
            onClick={toggleTheme}
          >
            <Icon name={theme === "dark" ? "sun" : "moon"} />
          </button>
        </div>
      </header>
      <section>
        <h1>{en ? "Your learning spaces" : "พื้นที่เรียนรู้ของคุณ"}</h1>
        <p>{en ? "Choose a space to get started." : "เลือกพื้นที่ที่อยากเรียนรู้วันนี้"}</p>
        <div className={css.grid}>
          {spaces.map((s, i) => (
            <article key={s.name}>
              <Landscape index={i} />
              <div className={css.body}>
                <div className={css.row}>
                  <h2 lang="en">{s.name}</h2>
                  <span
                    style={{ color: s.palette[4], background: s.palette[0] }}
                  >
                    {s.plans
                      ? en
                        ? "Planned"
                        : "อยู่ในแผน"
                      : en
                        ? "Available"
                        : "เปิดใช้งาน"}
                  </span>
                </div>
                <b lang="en">{s.tag}</b>
                <p>{en ? s.en : s.th}</p>
                {s.plans ? (
                  <details>
                    <summary>
                      {en ? "Explore plans" : "ดูแผนพัฒนา"}
                      <Icon name="plus" />
                    </summary>
                    <ul>
                      {s.plans[en ? 1 : 0].map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </details>
                ) : (
                  <>
                    {" "}
                    <Link href="/dashboard">
                      {en ? "Open" : "เข้า"} USK Preparation{" "}
                      <Icon name="right" />
                    </Link>
                    <Link
                      href="/interview"
                      style={{
                        marginTop: 10,
                        background: "transparent",
                        color: "inherit",
                        borderColor: "var(--edge)",
                      }}
                    >
                      USK Mock Interview <Icon name="right" />
                    </Link>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
