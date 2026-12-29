/* Quiet Hour help guide. Each step is a screenshot of the app (img/help/<shot>.webp);
   the numbered markers are drawn on top from help-marks.js, which the screenshot script writes. */
window.QH_HELP = [
  { group: "For you", topics: [
    { id: "earn", title: "Earn acorns", icon: "img/acorn.webp", steps: [
      { shot: "earn-start", marks: ["Pick how long you'll focus.", "Tap Start."],
        text: "Every 15 minutes the timer is running, you earn one acorn. Paused time doesn't count." },
      { shot: "earn-ring", marks: ["The green ring fills up as you focus. When it's full: +1 acorn!"],
        text: "Stopped early? Your leftover minutes are saved and count toward the next acorn." }
    ]},
    { id: "shop", title: "Get a coupon", icon: "img/s-lunch.webp", steps: [
      { shot: "shop-open", marks: ["Tap the acorn to open the shop.", "Tap Get it on the coupon you want."],
        text: "A grey button tells you how many more acorns you need." },
      { shot: "shop-confirm", marks: ["Tap Yes to spend the acorns."],
        text: "The coupon goes to My coupons. Use it whenever you're ready." }
    ]},
    { id: "use", title: "Use a coupon", icon: "img/s-kitchen.webp", steps: [
      { shot: "use-open", marks: ["Open My coupons.", "Tap Use it."] },
      { shot: "use-checks", marks: ["Tick this one yourself.", "A parent ticks this one and types the parent PIN.", "Tap Use coupon."],
        text: "Changed your mind? Give back returns the acorns." }
    ]},
    { id: "music", title: "Focus music", icon: "img/musicbox.webp", steps: [
      { shot: "music", marks: ["Tap the music box.", "Pick a style.", "Set the volume."],
        text: "The music starts with the timer and fades out when time is up. Pick No music to turn it off." }
    ]},
    { id: "timer", title: "Timer tips", icon: "img/m-piano.webp", steps: [
      { shot: "timer", marks: ["Arrows change the hours, minutes and seconds. You can also type the numbers.", "Quick times in minutes.", "Bell: a soft chime at the end, on or off.", "Fullscreen."],
        text: "Keyboard: Space starts or pauses, F goes fullscreen. Tap any animal for a friendly word." }
    ]}
  ]},
  { group: "For parents", topics: [
    { id: "pin", title: "Parent PIN", icon: "img/s-cash.webp", steps: [
      { shot: "pin-set", marks: ["Type 4 digits, then the same 4 again."],
        text: "The first time the Parent box is ticked, you choose the PIN. It's needed to OK a coupon, show the family code and stop syncing." },
      { shot: "pin-change", marks: ["Change it any time under History."] }
    ]},
    { id: "sync", title: "Turn on sync", icon: "img/m-ambient.webp", steps: [
      { shot: "sync-on", marks: ["Open History.", "Tap Turn on sync, then type the parent PIN."],
        text: "Do this first on the device whose acorns you want to keep (her tablet)." },
      { shot: "sync-code", marks: ["This is the family code. Keep it private.", "Copy the join link and send it to yourself (message or email)."] }
    ]},
    { id: "join", title: "Add another device", icon: "img/m-synth.webp", steps: [
      { shot: "join", marks: ["Open the join link on the other device: the code is filled in. Or tap Join with a code and paste it.", "Pick Use the shared wallet only, so test acorns on this device aren't added.", "Tap Join."] },
      { shot: "joined", marks: ["Done: both devices now share one wallet."],
        text: "Leftover minutes toward the next acorn are counted on each device; whole acorns are shared." }
    ]},
    { id: "offline", title: "Offline and stopping sync", icon: "img/m-flute.webp", steps: [
      { shot: "offline", marks: ["No internet? Everything keeps working. This shows what is waiting to upload."],
        text: "Changes upload by themselves when the device is back online, even weeks later. Nothing is lost or counted twice." },
      { shot: "sync-tools", marks: ["Sync now: try right away.", "Show family code (needs the PIN).", "Stop syncing: this device keeps its acorns but stops sharing."] }
    ]}
  ]}
];
