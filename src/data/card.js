// All placeholder content for the card. Replace with your own.

export const YEAR = 2027
export const GREETING = 'Happy New Year'
export const SENDER = '[Your name]'

// Five memories from 2026, each one a 3D object on the two game pages.
// The list order is the order of the dotted path that links them.
// page: 'left' or 'right'.
// at: [x, y] on the page, 0–297 wide, 0–420 tall. This is where the envelope sits beside its object.
// date: 'YYYY-MM-DD'. Dates marked "placeholder" need the real day.
export const MEMORIES = [
  {
    id: 'puppy',
    title: 'We got Yuki',
    label: 'Yuki the Fluffy', // heading shown on the page, in front of the object
    labelAt: [74, 392],
    date: '2026-04-01', // placeholder: April 2026, set the real day
    img: 'https://picsum.photos/seed/puppy/800/800',
    highlight: 'I love him, and I love you.',
    dateText: 'April 2026', // shown instead of the full date
    page: 'left',
    at: [120, 350],
    letter: [
      'Every good love story has a plot twist nobody saw coming. Ours arrived on four legs, with the fluffiest coat in the city. We went to get a rabbit, and we came home with the cutest one. Yuki walked into our lives like he had always meant to be there.',
      'Life before him feels like a book with its best chapter missing. Now he is the first thing you see in the morning and the last thing at night. His wild energy, his sudden zoomies across the floor, the way he is always certain he deserves the best spot on the sofa. Every ordinary day turns a little more adorable because he is in it.',
      'You might not remember this, but back when you used to come over to study at my place, you told me you were getting a Labrador puppy. You were so excited about it, and then it did not happen. When I asked if the puppy had come, you just gave me a silent nod. That little moment stayed with me, and I always wanted to get you one.',
      'If 2026 was a story, Yuki is its greatest gift, and I am sure he knows he is loved. So let me say it the way every good romance does: I love him, and I love you.',
    ],
  },
  {
    id: 'college',
    title: 'She started college',
    label: "World's most chill college",
    labelAt: [150, 186],
    date: '2026-09-01', // placeholder: set the day she started
    dateText: 'September 2026',
    highlight: 'So go out there and live it to the fullest. I cannot wait to see every page you write.',
    img: 'https://picsum.photos/seed/college/800/800',
    page: 'left',
    at: [150, 200],
    letter: [
      'Every great story has a chapter that changes everything, and this one is yours. Starting college is the moment a new story begins, full of possibilities you cannot even picture yet. It is one of the most important moments of your life, and maybe of the whole year.',
      'This new phase will teach you more than you expect. It will shape your career, your mind and your soul, and it will quietly make you into the person you are going to be. Somewhere in those lecture halls and late-night conversations, you will make memories you never want to forget, and friends who will stay with you for life.',
      'So go out there and live it to the fullest. I cannot wait to see every page you write.',
    ],
  },
  {
    id: 'laptop',
    title: 'We got a Samsung Galaxy Book 4',
    label: 'A cool laptop',
    labelAt: [206, 394],
    date: '2026-10-01', // placeholder: set the real day
    dateText: 'October 2026',
    highlight: 'I hope you make the very best use of it.',
    img: 'https://picsum.photos/seed/laptop/800/800',
    page: 'right',
    at: [150, 330],
    letter: [
      'Every heroine needs a trusty sidekick, and for a long time your old laptop was yours. It was loyal, it was stubborn, and it made us cry more times than we can count. It was wired to our hearts in the worst way, because it would start working all of a sudden, right out of the blue, just when we needed it least.',
      'So this one is a much-needed upgrade, and I hope it brings a little more ease and a little more magic into your days. Whatever you write, design or dream up on it, I hope you make the very best use of it.',
    ],
  },
  {
    id: 'iphone',
    title: 'We got an iPhone',
    label: 'iPhone childhood dream',
    labelAt: [170, 232],
    date: '2026-10-01', // placeholder: set the real day
    dateText: 'October 2026',
    highlight: 'I hope every photo you take on it reminds you of how much you are loved.',
    img: 'https://picsum.photos/seed/iphone/800/800',
    page: 'right',
    at: [160, 200],
    letter: [
      'Every girl has a childhood wish she carries around quietly for years, and this one was yours. Right after Yuki, this was the biggest wish of 2026 for you, and it was a little bit of a dream come true.',
      'I feel so happy that I got to fulfill two of your childhood wishes this year. It means a lot to me to be the one who makes those little dreams real. I really hope you like it, and I hope every photo you take on it reminds you of how much you are loved.',
      'Surprisingly, this one has a story like the Labrador puppy did. I remember you went off so excited with your papa to get an iPhone, and you came back with a Samsung A32 instead. I felt bad for you then, too, and I am glad this time the dream came true.',
    ],
  },
  {
    id: 'love',
    title: 'We fell more in love',
    label: 'A lot of love',
    labelAt: [226, 126],
    date: '2026-12-01', // placeholder: set a moment that marks it
    dateText: 'Forever',
    highlight: 'I love you always and forever.',
    img: 'https://picsum.photos/seed/love/800/800',
    page: 'right',
    at: [240, 150],
    letter: [
      'Every love story needs a finale, and the best part of this year is that we got through it together. It had its ups and its downs, its quiet days and its loud, messy ones, and somehow we made it to the very last page, still holding hands.',
      'Through all of it, I feel our love has only grown deeper. Thank you, 2026, for all the good moments. I wish us an even better 2027, where we grow together and reach our goals and dreams side by side.',
      'I love you always and forever.',
    ],
  },
]
