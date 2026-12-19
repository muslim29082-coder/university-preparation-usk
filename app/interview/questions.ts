export const sets = [
  {
    title: "Getting to know you",
    items: [
      [
        "Introduction",
        "Could you introduce yourself and tell us about something you enjoy learning?",
        "Introduce yourself briefly. Pick one subject and explain why you enjoy it.",
        "I’m a secondary school student from southern Thailand. I enjoy biology because…",
      ],
      [
        "Motivation",
        "Why do you want to become a doctor?",
        "Describe a real moment that shaped your decision. Connect it to a responsibility doctors have.",
        "I first became interested in medicine when…",
      ],
      [
        "Choosing USK",
        "Why would you like to study medicine at Universitas Syiah Kuala in Banda Aceh?",
        "Choose one detail you have verified about USK. Explain how it fits your goals.",
        "One thing that draws me to USK is…",
      ],
      [
        "Studying abroad",
        "How would you prepare for studying in Indonesia if you found the language difficult?",
        "Give a daily habit and explain how you would ask for help.",
        "I would practise Bahasa Indonesia every day by…",
      ],
      [
        "Future goals",
        "How do you hope to serve your community after graduation?",
        "Name a local need and one realistic way you could contribute.",
        "In my community, one challenge is…",
      ],
    ],
  },
  {
    title: "Scenarios & ethics",
    items: [
      [
        "Listening",
        "A patient seems nervous and stays silent. How would you start a conversation as a medical student?",
        "Introduce your role, ask permission and give the patient time.",
        "I would introduce myself as a student and ask…",
      ],
      [
        "Privacy",
        "A friend asks why a neighbour is in hospital. How would you respond?",
        "Acknowledge their concern without confirming or sharing private information.",
        "I understand that you’re worried, but…",
      ],
      [
        "Teamwork",
        "Two classmates disagree about a group project. What would you do?",
        "Listen to each side, identify a shared goal and suggest a next step.",
        "First, I would ask each person to explain…",
      ],
      [
        "Integrity",
        "You notice an error in a report you have already submitted. What do you do next?",
        "Explain who you would tell, how you would correct it and how to prevent a repeat.",
        "I would contact my supervisor right away because…",
      ],
      [
        "Reflection",
        "Tell us about a time you received difficult feedback. What changed afterwards?",
        "Describe the feedback, your response and a concrete change.",
        "At first, I found it difficult to hear that…",
      ],
    ],
  },
];
export const tips: [RegExp, string, string][] = [
  [/\bI am agree\b/i, "I agree", "Agree is a verb."],
  [
    /\bI want to be doctor\b/i,
    "I want to be a doctor",
    "Use an article before a singular job title.",
  ],
  [
    /\bI am interesting in\b/i,
    "I am interested in",
    "Interested describes how you feel.",
  ],
  [
    /\bI prefer study\b/i,
    "I prefer studying",
    "After prefer, use studying or to study.",
  ],
  [/\bmore better\b/i, "better", "Better is already comparative."],
  [/\bI want study\b/i, "I want to study", "Use want + to + verb."],
  [
    /\bI feel productivity\b/i,
    "I feel productive",
    "Use an adjective to describe how you feel.",
  ],
];
