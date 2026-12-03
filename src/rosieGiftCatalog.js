// US retailer product pages checked December 3, 2026; prices are reference prices, not live quotes.
export const gifts = [
  { title: "Solitaire and Other Solo Card Games", price: 17, category: "Games", merchant: "Uncommon Goods", url: "https://www.uncommongoods.com/product/solitaire-and-other-solo-card-games", tags: "cards puzzles quiet solo reading" },
  { title: "50 Victorian Parlour Games", price: 22, category: "Games", merchant: "Uncommon Goods", url: "https://www.uncommongoods.com/product/50-victorian-parlour-games-to-play-today", tags: "history party trivia friends family games" },
  { title: "Scratch & Swing Golf Challenges", price: 24, category: "Sports", merchant: "Uncommon Goods", url: "https://www.uncommongoods.com/product/scratch-swing-golf-challenges-3-game-pack", tags: "golf sports outdoors fitness" },
  { title: "LEGO Mini Orchid", price: 29.99, category: "Creative & home", merchant: "LEGO", url: "https://www.lego.com/en-us/product/mini-orchid-10343", tags: "plants flowers garden lego building craft decor" },
  { title: "LEGO Lucky Bamboo", price: 29.99, category: "Creative & home", merchant: "LEGO", url: "https://www.lego.com/en-us/product/lucky-bamboo-10344", tags: "plants garden lego building craft decor zen" },
  { title: "Guess the Pet Tabletop Game", price: 30, category: "Games", merchant: "Uncommon Goods", url: "https://www.uncommongoods.com/product/guess-the-pet-tabletop-game", tags: "dog cat pets animals family party" }
];
export const categories = ["All gifts", "Creative & home", "Games", "Sports", "Technology", "Food & drink", "Books"];
export function giftLimit(value) {
  const n = Number(String(value || "").replace(/^\$/, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}
export function selectGifts({ budget, min = 0, max = Infinity, category = "All gifts", wishes = [] } = {}) {
  const cap = Math.min(max, giftLimit(budget) ?? Infinity);
  const terms = (wishes || []).map(w => w.title || "").join(" ").toLowerCase().split(/[^a-z0-9]+/).filter(x => x.length > 2);
  const score = item => terms.reduce((n,t) => n + ((" " + item.tags + " " + item.title.toLowerCase() + " ").includes(t) ? 1 : 0), 0);
  return gifts.filter(g => g.price >= min && g.price <= cap && (category === "All gifts" || g.category === category)).sort((a,b) => score(b)-score(a) || a.price-b.price);
}
