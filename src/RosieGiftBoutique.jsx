import React, { useState } from "react";
import { categories, giftLimit, selectGifts } from "./rosieGiftCatalog.js";
import "./RosieGiftBoutique.css";
const ranges = [{ label: "Any price", min: 0, max: Infinity }, { label: "Under $25", min: 0, max: 24.99 }, { label: "$25–50", min: 25, max: 50 }, { label: "$50–100", min: 50, max: 100 }, { label: "$100+", min: 100, max: Infinity }];
const iconArt = "/randomizers/secret-santa/07-gift-collection.webp";
export default function RosieGiftBoutique({ budget, wishes, recipientName, onAdd }) {
  const [range, setRange] = useState(0), [category, setCategory] = useState("All gifts"), [added, setAdded] = useState([]);
  const cap = giftLimit(budget);
  const picks = selectGifts({ budget, ...ranges[range], category, wishes });
  const effectiveMax = Math.min(cap ?? Infinity, ranges[range].max);
  const query = (category === "All gifts" ? "thoughtful secret santa gifts" : category + " gifts") + (Number.isFinite(effectiveMax) ? " under $" + effectiveMax : "");
  const browse = "https://www.google.com/search?tbm=shop&q=" + encodeURIComponent(query);
  return <section className="ss-boutique ss-paper" aria-label="Rosie's Gift Boutique">
    <header><img src={iconArt} alt="" loading="lazy"/><div><span className="ss-eyebrow">CURATED BY ROSIE</span><h3>Gift Boutique</h3><p>{recipientName ? "Ideas for " + recipientName + " based on their wishlist." : "Discover gifts or add an idea to your wishlist."}{cap ? " Exchange limit: $" + cap.toFixed(2).replace(/\.00$/, "") + "." : ""}</p></div></header>
    <div className="ss-boutique-filters"><label>Price range<select value={range} onChange={e => setRange(Number(e.target.value))}>{ranges.map((r,i) => <option value={i} key={r.label}>{r.label}</option>)}</select></label><label>Category<select value={category} onChange={e => setCategory(e.target.value)}>{categories.map(c => <option key={c}>{c}</option>)}</select></label></div>
    <div className="ss-boutique-grid">{picks.map(g => <article key={g.url}><span className="ss-eyebrow">{g.category}</span><h4>{g.title}</h4><p><strong>About ${g.price.toFixed(2)}</strong> · {g.merchant}</p><a className="ss-button" href={g.url} target="_blank" rel="noopener noreferrer">SHOP PRODUCT</a>{onAdd && <button type="button" className="ss-button ss-button--quiet" disabled={added.includes(g.url)} onClick={() => { onAdd(g); setAdded(prev => [...prev,g.url]); }}>{added.includes(g.url) ? "ADDED TO DRAFT" : "+ ADD TO WISHLIST"}</button>}</article>)}</div>
    {!picks.length && <p>No curated picks match these filters yet. Try broader filters or browse retailer results.</p>}
    {ranges[range].min <= effectiveMax && <a className="ss-button ss-button--quiet" href={browse} target="_blank" rel="noopener noreferrer">BROWSE MORE GIFTS</a>}
    <p className="ss-hint">Reference prices can change; check the retailer for current price, availability and shipping. The external shopping search may include items outside the chosen range.{onAdd ? " Save your wishlist to keep new ideas." : ""}</p>
  </section>;
}
