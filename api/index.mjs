// server/app.ts
import crypto9 from "crypto";
import "dotenv/config";
import { EventEmitter } from "events";
import express from "express";
import fs4 from "fs";
import multer2 from "multer";
import path4 from "path";

// src/lib/smartSearch.ts
function normalizeSearchText(input) {
  return String(input || "").normalize("NFC").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\u09AF\u09BC/g, "\u09DF").replace(/\u09A1\u09BC/g, "\u09DC").replace(/\u09A2\u09BC/g, "\u09DD").toLowerCase().replace(/\s+/g, " ").trim();
}
function cleanSearchKeyword(input) {
  return String(input || "").normalize("NFC").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
}
var BILINGUAL_SYNONYM_GROUPS = [
  ["\u09B9\u09C1\u09A1\u09BF", "hoodie", "hoodies", "sweatshirt", "\u099C\u09CD\u09AF\u09BE\u0995\u09C7\u099F", "jacket", "\u09B6\u09C0\u09A4", "winter"],
  ["\u099F\u09BF-\u09B6\u09BE\u09B0\u09CD\u099F", "\u099F\u09BF\u09B6\u09BE\u09B0\u09CD\u099F", "\u099F\u09BF \u09B6\u09BE\u09B0\u09CD\u099F", "t-shirt", "tshirt", "tee"],
  ["\u09B6\u09BE\u09B0\u09CD\u099F", "shirt", "shirts"],
  ["\u09AA\u09CD\u09AF\u09BE\u09A8\u09CD\u099F", "pant", "pants", "trouser", "\u099C\u09BF\u09A8\u09CD\u09B8", "jeans"],
  ["\u09AA\u09BE\u099E\u09CD\u099C\u09BE\u09AC\u09BF", "panjabi", "punjabi", "kurta"],
  ["\u09B6\u09BE\u09DC\u09BF", "\u09B6\u09BE\u09A1\u09BC\u09BF", "saree", "sari"],
  ["\u099C\u09C1\u09A4\u09BE", "\u099C\u09C1\u09A4\u09CB", "shoe", "shoes", "sneaker", "sneakers", "footwear"],
  ["\u09AC\u09CD\u09AF\u09BE\u0997", "bag", "bags", "backpack", "\u09A4\u09B2\u09C7", "tote", "wallet", "\u0993\u09DF\u09BE\u09B2\u09C7\u099F", "\u0993\u09AF\u09BC\u09BE\u09B2\u09C7\u099F"],
  ["\u0998\u09DC\u09BF", "\u0998\u09A1\u09BC\u09BF", "watch", "watches", "smartwatch"],
  ["\u09AB\u09CB\u09A8", "\u09AE\u09CB\u09AC\u09BE\u0987\u09B2", "phone", "mobile", "smartphone"],
  ["\u09B9\u09C7\u09A1\u09AB\u09CB\u09A8", "headphone", "headphones", "earphone", "earbuds", "\u0987\u09DF\u09BE\u09B0\u09AB\u09CB\u09A8", "\u0987\u09AF\u09BC\u09BE\u09B0\u09AB\u09CB\u09A8"],
  ["\u099A\u09B6\u09AE\u09BE", "\u09B8\u0999\u09CD\u0997\u09CD\u09B2\u09BE\u09B8", "\u09B8\u09BE\u09A8\u0997\u09CD\u09B2\u09BE\u09B8", "sunglass", "sunglasses", "glasses"],
  ["\u09AB\u09C7\u09B8\u0993\u09DF\u09BE\u09B6", "\u09AB\u09C7\u09B8\u0993\u09AF\u09BC\u09BE\u09B6", "face wash", "facewash", "cleanser", "\u09B9\u09B2\u09C1\u09A6", "turmeric"],
  ["\u09B2\u09CB\u09B6\u09A8", "lotion", "body lotion", "\u09AC\u09A1\u09BF \u09B2\u09CB\u09B6\u09A8"],
  ["\u0995\u09CD\u09B0\u09BF\u09AE", "cream", "moisturizer", "\u09AE\u09DF\u09C7\u09B6\u09CD\u099A\u09BE\u09B0\u09BE\u0987\u099C\u09BE\u09B0", "\u09AE\u09AF\u09BC\u09C7\u09B6\u09CD\u099A\u09BE\u09B0\u09BE\u0987\u099C\u09BE\u09B0"],
  ["\u09B8\u09BE\u09A8\u09B8\u09CD\u0995\u09CD\u09B0\u09BF\u09A8", "sunscreen", "sunblock", "spf"],
  ["\u09B8\u09CD\u0995\u09BF\u09A8\u0995\u09C7\u09DF\u09BE\u09B0", "\u09B8\u09CD\u0995\u09BF\u09A8\u0995\u09C7\u09AF\u09BC\u09BE\u09B0", "\u09B8\u09CD\u0995\u09BF\u09A8 \u0995\u09C7\u09DF\u09BE\u09B0", "\u09B8\u09CD\u0995\u09BF\u09A8 \u0995\u09C7\u09AF\u09BC\u09BE\u09B0", "skin care", "skincare", "beauty", "\u09AC\u09BF\u0989\u099F\u09BF"],
  ["\u09B6\u09CD\u09AF\u09BE\u09AE\u09CD\u09AA\u09C1", "shampoo", "hair", "\u099A\u09C1\u09B2"],
  ["\u09B8\u09BE\u09AC\u09BE\u09A8", "soap", "body wash"],
  ["\u09A4\u09C7\u09B2", "oil", "hair oil", "serum", "\u09B8\u09BF\u09B0\u09BE\u09AE"],
  ["\u09AA\u09BE\u09B0\u09AB\u09BF\u0989\u09AE", "\u0986\u09A4\u09B0", "perfume", "fragrance", "attar", "body spray"],
  ["\u09AC\u09C7\u09AC\u09BF", "\u09AC\u09BE\u099A\u09CD\u099A\u09BE", "\u09B6\u09BF\u09B6\u09C1", "baby", "beby", "kids", "kid"],
  ["\u09AB\u09CD\u09AF\u09BE\u09B6\u09A8", "fashion", "clothing", "\u09AA\u09CB\u09B6\u09BE\u0995", "\u099C\u09BE\u09AE\u09BE"],
  ["\u0985\u09AB\u09BE\u09B0", "\u09A1\u09BF\u09B8\u0995\u09BE\u0989\u09A8\u09CD\u099F", "\u099B\u09BE\u09DC", "\u099B\u09BE\u09A1\u09BC", "offer", "sale", "discount", "combo", "\u0995\u09AE\u09CD\u09AC\u09CB"],
  ["\u0995\u09C7\u099F\u09B2\u09BF", "kettle", "mug", "\u09AE\u0997", "bottle", "\u09AC\u09CB\u09A4\u09B2"],
  ["\u099A\u09BE\u09B0\u09CD\u099C\u09BE\u09B0", "charger", "cable", "\u0995\u09CD\u09AF\u09BE\u09AC\u09B2", "powerbank", "\u09AA\u09BE\u0993\u09DF\u09BE\u09B0 \u09AC\u09CD\u09AF\u09BE\u0982\u0995", "\u09AA\u09BE\u0993\u09AF\u09BC\u09BE\u09B0 \u09AC\u09CD\u09AF\u09BE\u0982\u0995"]
];
function expandQueryTerms(normalizedQuery) {
  const terms = /* @__PURE__ */ new Set();
  if (!normalizedQuery) return [];
  terms.add(normalizedQuery);
  const tokens = normalizedQuery.split(" ").filter((t) => t.length >= 1);
  for (const t of tokens) {
    terms.add(t);
  }
  for (const group of BILINGUAL_SYNONYM_GROUPS) {
    const normGroup = group.map((g) => normalizeSearchText(g));
    const hits = normGroup.some(
      (g) => normalizedQuery.includes(g) || tokens.includes(g)
    );
    if (hits) {
      for (const alt of normGroup) {
        terms.add(alt);
      }
    }
  }
  return Array.from(terms);
}
function searchProductsSmart(products, rawQuery, options = {}) {
  const { categoryId = null, sortBy = "featured" } = options;
  const scoped = products.filter((p) => {
    if (!p.is_active) return false;
    if (categoryId !== null && p.category_id !== categoryId) return false;
    return true;
  });
  const qNorm = normalizeSearchText(rawQuery);
  if (!qNorm) {
    const sorted = [...scoped];
    if (sortBy === "price-asc") sorted.sort((a, b) => a.price - b.price);
    else if (sortBy === "price-desc") sorted.sort((a, b) => b.price - a.price);
    return {
      results: sorted,
      matchedCategory: "",
      topProduct: sorted[0] || null
    };
  }
  const tokens = qNorm.split(" ").filter((t) => t.length >= 1);
  const expandedTerms = expandQueryTerms(qNorm);
  const scored = [];
  for (const product of scoped) {
    const nameNorm = normalizeSearchText(product.name || "");
    const catNorm = normalizeSearchText(product.category_name || "");
    const slugNorm = normalizeSearchText((product.slug || "").replace(/-/g, " "));
    const descNorm = normalizeSearchText(product.description || "");
    const detailsNorm = normalizeSearchText(
      Array.isArray(product.details) ? product.details.join(" ") : ""
    );
    const combined = `${nameNorm} ${catNorm} ${slugNorm} ${descNorm} ${detailsNorm}`;
    let score = 0;
    if (nameNorm === qNorm) score += 40;
    else if (nameNorm.startsWith(qNorm)) score += 26;
    else if (nameNorm.includes(qNorm)) score += 18;
    if (catNorm === qNorm) score += 20;
    else if (catNorm.includes(qNorm)) score += 12;
    if (slugNorm.includes(qNorm)) score += 10;
    if (detailsNorm.includes(qNorm)) score += 8;
    if (descNorm.includes(qNorm)) score += 6;
    let matchedTokenCount = 0;
    for (const tok of tokens) {
      if (tok.length < 2 && tokens.length > 1) continue;
      if (nameNorm.includes(tok)) {
        score += 7;
        matchedTokenCount += 1;
      } else if (catNorm.includes(tok)) {
        score += 5;
        matchedTokenCount += 1;
      } else if (detailsNorm.includes(tok) || slugNorm.includes(tok)) {
        score += 4;
        matchedTokenCount += 1;
      } else if (descNorm.includes(tok)) {
        score += 2.5;
        matchedTokenCount += 1;
      }
    }
    if (score === 0) {
      for (const alt of expandedTerms) {
        if (alt === qNorm) continue;
        if (nameNorm.includes(alt)) score += 10;
        else if (catNorm.includes(alt)) score += 8;
        else if (detailsNorm.includes(alt) || descNorm.includes(alt)) score += 4;
      }
    } else if (matchedTokenCount === tokens.length && tokens.length > 1) {
      score += 8;
    }
    if (score > 0 && combined.length > 0) {
      if (product.is_featured) score += 0.5;
      scored.push({ product, score });
    }
  }
  if (sortBy === "price-asc") {
    scored.sort((a, b) => a.product.price - b.product.price || b.score - a.score);
  } else if (sortBy === "price-desc") {
    scored.sort((a, b) => b.product.price - a.product.price || b.score - a.score);
  } else {
    scored.sort((a, b) => b.score - a.score || b.product.id - a.product.id);
  }
  const results = scored.map((s) => s.product);
  const topProduct = scored[0]?.product || null;
  return {
    results,
    matchedCategory: topProduct?.category_name || "",
    topProduct
  };
}
function matchCategoriesSmart(categories, rawQuery) {
  const qNorm = normalizeSearchText(rawQuery);
  if (!qNorm) return categories.filter((c) => c.is_active).slice(0, 6);
  const expanded = expandQueryTerms(qNorm);
  return categories.filter((c) => {
    if (!c.is_active) return false;
    const hay = normalizeSearchText(
      `${c.name || ""} ${(c.slug || "").replace(/-/g, " ")} ${c.description || ""}`
    );
    return expanded.some((term) => hay.includes(term));
  });
}

// src/types.ts
var ORDER_STATUSES = [
  "Pending",
  "Confirmed",
  "Processing",
  "Shipped",
  "Delivered",
  "Cancelled"
];
var GAMING_ZONE_GAMES = [
  {
    id: "snake-io",
    name: "Snake.io: Slither Worms",
    genre: "Arcade",
    description: "Glide across the glowing arena, devour energy orbs, boost past rival worms, and grow into the longest serpent.",
    controlsHint: "Mouse / Touch Drag or Arrow Keys \xB7 Hold Click / Space to Boost"
  },
  {
    id: "real-bus-driving",
    name: "Real Bus Driving",
    genre: "Driving",
    description: "Steer your luxury city coach down the sunlit boulevard, dodge traffic, and pull into bus shelters to board passengers.",
    controlsHint: "Arrow Keys / WASD or On-Screen Steering & Pedals"
  },
  {
    id: "perfect-landing",
    name: "Perfect Landing: Plane Pilot",
    genre: "Flight",
    description: "Control altitude, airspeed, and pitch through mountain winds to nail smooth centerline touchdowns on short airport runways.",
    controlsHint: "Up/Down (Pitch), Left/Right (Throttle) or On-Screen Flight Controls"
  },
  {
    id: "dino-survivor",
    name: "Dino Survivor",
    genre: "Survival",
    description: "Outrun relentless prehistoric dinosaur waves, auto-fire plasma bolts, collect XP gems, and unlock stacked survival upgrades.",
    controlsHint: "WASD / Arrow Keys or Touch Pad \xB7 Auto-Fire Enabled"
  },
  {
    id: "ludo-king",
    name: "Ludo King",
    genre: "Board",
    description: "Roll the lucky dice, sprint 4 tokens around the classic 4-corner board, capture opponents, and race all tokens safely home.",
    controlsHint: "Click / Tap Dice to Roll \xB7 Click Highlighted Token to Move"
  },
  {
    id: "arrow-puzzle",
    name: "Arrow Escape Puzzle",
    genre: "Puzzle",
    description: "Spot arrows with a clear path to the edge and tap them in the right order to untangle every vibrant level.",
    controlsHint: "Tap / Click Any Clear Arrow \xB7 Use Hint When Stuck"
  },
  {
    id: "cooking-fever",
    name: "Cooking Fever: Bistro",
    genre: "Arcade",
    description: "Grill sizzling patties, cook golden fries, pour chilled sodas, and serve counter guests before their patience runs out.",
    controlsHint: "Tap Grill / Drink Stations \xB7 Tap Ready Plates to Serve"
  },
  {
    id: "word-search",
    name: "Word Search Quest",
    genre: "Word",
    description: "Swipe or drag across hidden horizontal, vertical, and diagonal words across themed puzzles before the clock runs down.",
    controlsHint: "Click & Drag (or Touch Drag) Letters \xB7 Tap Hint to Reveal"
  },
  {
    id: "vlinder-dressup",
    name: "Vlinder Avatar Dress Up",
    genre: "Fashion",
    description: "Mix hairstyles, expressions, outfits, shoes, wings, and magical props to style your avatar and score on the Runway!",
    controlsHint: "Tap Style Categories & Colors \xB7 Click Score Look for Points"
  },
  {
    id: "paper-io",
    name: "Paper.io: Territory Wars",
    genre: "Arcade",
    description: "Claim colorful territory across the smooth arena, loop back safely to expand your kingdom, and cut off rival trails!",
    controlsHint: "Arrow Keys / WASD / Swipe / Mobile D-Pad"
  },
  {
    id: "temple-run",
    name: "Temple Endless Runner",
    genre: "Runner",
    description: "Sprint through an ancient sunlit jungle temple in dynamic 3D perspective, dodge stone pillars, leap traps, and collect golden idols!",
    controlsHint: "Left/Right Switch Lane \xB7 Up Jump \xB7 Down Slide / Mobile Pad"
  },
  {
    id: "shark-evolution",
    name: "Shark Ocean Hunt",
    genre: "Arcade",
    description: "Swim through a sunlit underwater reef, hunt fish schools to grow larger, lunge boost through targets, and dodge sea mines!",
    controlsHint: "Mouse / Touch Drag or Arrow Keys \xB7 Space / Boost Button"
  },
  {
    id: "piano-tiles",
    name: "Piano Beat Tiles",
    genre: "Music",
    description: "Tap falling glossy piano keys on the beat to play real synthesized melodies and build nonstop streak combos!",
    controlsHint: "Tap Tiles or Press A / S / D / F Keys"
  },
  {
    id: "car-racing",
    name: "Car Racing Turbo",
    genre: "Driving",
    description: "Race your sleek sports car along a sunlit highway, weave past rival traffic, grab coins, and trigger Nitro boost!",
    controlsHint: "Left/Right Steer \xB7 Up/Space Nitro Boost / Mobile Pad"
  },
  {
    id: "2048-puzzle",
    name: "2048 Puzzle",
    genre: "Puzzle",
    description: "Slide numbered tiles across the sleek wooden board, merge matching powers, and reach the legendary 2048 tile!",
    controlsHint: "Arrow Keys / Swipe / On-Screen Arrows"
  },
  {
    id: "tetris-classic",
    name: "Tetris Classic",
    genre: "Puzzle",
    description: "Stack vibrant beveled blocks with ghost-piece preview, rotate smartly, clear lines, and level up the speed!",
    controlsHint: "Left/Right Move \xB7 Up Rotate \xB7 Down Drop \xB7 Space Hard Drop"
  },
  {
    id: "bubble-shooter",
    name: "Bubble Shooter",
    genre: "Arcade",
    description: "Aim your precision cannon, bounce glossy bubbles off walls, and pop colorful clusters before they reach the bottom!",
    controlsHint: "Move Pointer / Touch to Aim \xB7 Tap / Click to Shoot"
  },
  {
    id: "fruit-slice",
    name: "Fruit Slice",
    genre: "Arcade",
    description: "Swipe your glowing blade to slice flying juicy fruits into halves with splash combos while avoiding spiked bombs!",
    controlsHint: "Swipe / Drag Mouse or Finger Across Fruits"
  },
  {
    id: "wood-block",
    name: "Wood Block Puzzle",
    genre: "Puzzle",
    description: "Place warm carved wooden blocks onto the 8\xD78 grid, clear full rows or columns, and chase huge combo bonuses!",
    controlsHint: "Tap a Block Piece, Then Tap the Board to Place"
  },
  {
    id: "flying-bird",
    name: "Flying Bird",
    genre: "Arcade",
    description: "Flap smoothly across a sunlit parallax sky and thread through bamboo stone gates for a soaring high score!",
    controlsHint: "Tap Screen / Click / Space / Up Arrow to Flap"
  },
  {
    id: "memory-card",
    name: "Memory Card Match",
    genre: "Puzzle",
    description: "Flip crisp tactile cards to discover matching pairs in the fewest moves and fastest time!",
    controlsHint: "Tap Any Two Cards to Match Pairs"
  },
  {
    id: "tic-tac-toe",
    name: "Tic Tac Toe",
    genre: "Board",
    description: "Challenge a smart unbeatable AI bot or play a friend locally on a bold high-contrast wooden grid.",
    controlsHint: "Tap Any Open Square \xB7 Switch AI / 2-Player Mode"
  },
  {
    id: "chess-ai",
    name: "Chess vs AI",
    genre: "Board",
    description: "Play real legal-move chess on a tournament-green & walnut board against a responsive AI opponent.",
    controlsHint: "Tap a Piece to Highlight Legal Moves \xB7 Tap Target Square"
  },
  {
    id: "water-sort",
    name: "Water Sort Puzzle",
    genre: "Puzzle",
    description: "Pour layered glowing liquids between crystal tubes until every tube holds a single pure color!",
    controlsHint: "Tap Source Tube, Then Destination Tube"
  },
  {
    id: "brick-breaker",
    name: "Brick Breaker",
    genre: "Arcade",
    description: "Bounce a blazing energy ball off your metallic paddle to shatter multi-hit bricks across dynamic levels!",
    controlsHint: "Move Mouse / Touch Drag or Left/Right Keys"
  },
  {
    id: "basketball-shot",
    name: "Basketball Shot",
    genre: "Sports",
    description: "Drag to set power and arc angle, launch the leather basketball through the hoop, and rack up swish streaks!",
    controlsHint: "Drag Backward on Court to Aim & Release to Shoot"
  },
  {
    id: "minesweeper",
    name: "Minesweeper",
    genre: "Puzzle",
    description: "Deduce safe squares from number clues, flag hidden mines with touch-friendly Flag mode, and clear the board!",
    controlsHint: "Tap to Reveal \xB7 Toggle Flag Mode for Mines"
  },
  {
    id: "candy-match",
    name: "Candy Match",
    genre: "Puzzle",
    description: "Swap glossy jewel candies to line up 3 or more, trigger sparkling cascades, and beat the move target!",
    controlsHint: "Tap One Candy, Then an Adjacent Candy to Swap"
  },
  {
    id: "gold-miner",
    name: "Gold Miner",
    genre: "Arcade",
    description: "Time your swinging steel claw to haul golden nuggets, bright diamonds, and bonus bags before the clock runs out!",
    controlsHint: "Tap / Click / Space / Down Arrow to Launch Claw"
  },
  {
    id: "word-guess",
    name: "Word Guess",
    genre: "Word",
    description: "Crack the secret 5-letter word in 6 tries using crisp color-coded letter clues and the on-screen keyboard!",
    controlsHint: "Type on Keyboard or Tap On-Screen Letters"
  }
];

// server/communityStore.ts
import crypto4 from "crypto";

// server/auth.ts
import crypto2 from "crypto";

// server/db.ts
import crypto from "crypto";
import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import zlib from "zlib";

// server/standardCategories.ts
var STANDARD_ECOMMERCE_CATEGORIES = [
  { name: "Electronics & Gadgets", slug: "electronics-gadgets", description: "Smart devices, everyday electronics, and tech essentials." },
  { name: "Smartphones & Tablets", slug: "smartphones-tablets", description: "Mobile phones, tablets, and feature phones." },
  { name: "Mobile Accessories", slug: "mobile-accessories", description: "Chargers, cables, power banks, cases, and screen protectors." },
  { name: "Computers & Laptops", slug: "computers-laptops", description: "Laptops, desktops, monitors, keyboards, and storage." },
  { name: "Audio & Headphones", slug: "audio-headphones", description: "Earbuds, wireless headphones, speakers, and microphones." },
  { name: "Watches & Wearables", slug: "watches-wearables", description: "Smartwatches, fitness bands, and classic wristwatches." },
  { name: "Cameras & Photography", slug: "cameras-photography", description: "DSLR cameras, tripods, gimbals, and studio lighting." },
  { name: "Gaming & Consoles", slug: "gaming-consoles", description: "Controllers, headsets, gaming chairs, and accessories." },
  { name: "Men's Fashion", slug: "mens-fashion", description: "Shirts, t-shirts, jeans, trousers, and men\u2019s apparel." },
  { name: "Women's Fashion", slug: "womens-fashion", description: "Sarees, kurtis, dresses, tops, and everyday wear." },
  { name: "Traditional & Ethnic Wear", slug: "traditional-ethnic-wear", description: "Panjabi, fatua, salwar kameez, and festive collections." },
  { name: "Shoes & Footwear", slug: "shoes-footwear", description: "Sneakers, formal shoes, sandals, and casual footwear." },
  { name: "Bags & Luggage", slug: "bags-luggage", description: "Backpacks, handbags, wallets, and travel luggage." },
  { name: "Jewellery & Accessories", slug: "jewellery-accessories", description: "Necklaces, earrings, bracelets, belts, and sunglasses." },
  { name: "Health & Beauty", slug: "health-beauty", description: "Personal care, wellness devices, and beauty essentials." },
  { name: "Skincare & Haircare", slug: "skincare-haircare", description: "Cleansers, serums, shampoos, oils, and daily care." },
  { name: "Perfumes & Fragrances", slug: "perfumes-fragrances", description: "Perfumes, body sprays, attar, and gift sets." },
  { name: "Groceries & Daily Essentials", slug: "groceries-essentials", description: "Pantry staples, oil, rice, spices, and household goods." },
  { name: "Food & Beverages", slug: "food-beverages", description: "Snacks, tea, coffee, honey, organic foods, and drinks." },
  { name: "Home & Kitchen", slug: "home-kitchen", description: "Cookware, dining, organizers, bedding, and kitchen tools." },
  { name: "Home Appliances", slug: "home-appliances", description: "Blenders, kettles, irons, fans, rice cookers, and more." },
  { name: "Furniture & Decor", slug: "furniture-decor", description: "Racks, lamps, wall art, curtains, and living space decor." },
  { name: "Baby, Kids & Maternity", slug: "baby-kids-maternity", description: "Baby care, diapers, kids clothing, and maternity items." },
  { name: "Toys & Hobbies", slug: "toys-hobbies", description: "Educational toys, puzzles, RC toys, and collectibles." },
  { name: "Sports & Fitness", slug: "sports-fitness", description: "Gym gear, yoga mats, sportswear, and outdoor games." },
  { name: "Books & Stationery", slug: "books-stationery", description: "Books, notebooks, pens, art supplies, and office tools." },
  { name: "Automotive & Motorbike", slug: "automotive-motorbike", description: "Helmets, car care, tools, and riding accessories." },
  { name: "Tools & Hardware", slug: "tools-hardware", description: "Hand tools, power tools, electricals, and home repair." },
  { name: "Pet Supplies", slug: "pet-supplies", description: "Pet food, grooming, bowls, litter, and accessories." },
  { name: "Islamic & Lifestyle", slug: "islamic-lifestyle", description: "Prayer mats, tasbih, caps, Islamic books, and attar." },
  { name: "Gifts & Occasions", slug: "gifts-occasions", description: "Gift boxes, flowers, Eid/wedding gifts, and party items." },
  { name: "Garden & Outdoor", slug: "garden-outdoor", description: "Planters, seeds, gardening tools, and patio items." }
];
var STANDARD_CATEGORIES_SEED_KEY = "_standard_categories_seeded_v1";

// server/db.ts
var DATA_DIR = process.env.VERCEL ? path.resolve("/tmp", "geniebazar-data") : path.resolve(process.cwd(), "data");
var UPLOADS_DIR = path.resolve(DATA_DIR, "uploads");
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}
var DB_PATH = path.resolve(DATA_DIR, "geniebazar.db");
function initSchema(database) {
  database.pragma("journal_mode = WAL");
  database.pragma("foreign_keys = ON");
  database.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      recovery_key_hash TEXT NOT NULL,
      token_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS hero_slides (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL,
      button_text TEXT NOT NULL DEFAULT '',
      button_link TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS promo_slides (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL,
      link_url TEXT NOT NULL DEFAULT '',
      link_text TEXT NOT NULL DEFAULT 'Explore Offer',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      price REAL NOT NULL,
      compare_at_price REAL,
      description TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '[]',
      images TEXT NOT NULL DEFAULT '[]',
      stock INTEGER NOT NULL DEFAULT 0,
      product_type TEXT NOT NULL DEFAULT 'direct' CHECK(product_type IN ('direct', 'external')),
      external_url TEXT NOT NULL DEFAULT '',
      is_featured INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT NOT NULL UNIQUE,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_phone_normalized TEXT NOT NULL,
      delivery_address TEXT NOT NULL,
      order_notes TEXT NOT NULL DEFAULT '',
      subtotal REAL NOT NULL,
      delivery_fee REAL NOT NULL,
      total_amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      product_image TEXT NOT NULL DEFAULT '',
      unit_price REAL NOT NULL,
      quantity INTEGER NOT NULL,
      line_total REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      changed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS media (
      id TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL,
      data BLOB NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS visitor_sessions (
      session_id TEXT PRIMARY KEY,
      visitor_id TEXT NOT NULL,
      first_seen_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      is_online INTEGER NOT NULL DEFAULT 1,
      current_view TEXT NOT NULL DEFAULT 'home',
      current_game TEXT NOT NULL DEFAULT '',
      device_type TEXT NOT NULL DEFAULT 'desktop'
    );

    CREATE INDEX IF NOT EXISTS idx_visitor_sessions_visitor_id ON visitor_sessions(visitor_id);
    CREATE INDEX IF NOT EXISTS idx_visitor_sessions_last_seen ON visitor_sessions(last_seen_at);

    CREATE TABLE IF NOT EXISTS page_views (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visitor_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      view_name TEXT NOT NULL,
      path_detail TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_page_views_created_at ON page_views(created_at);

    CREATE TABLE IF NOT EXISTS game_plays (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visitor_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      game_id TEXT NOT NULL,
      game_name TEXT NOT NULL,
      score INTEGER NOT NULL DEFAULT 0,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 0,
      played_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_game_plays_game_id ON game_plays(game_id);
    CREATE INDEX IF NOT EXISTS idx_game_plays_played_at ON game_plays(played_at);

    CREATE TABLE IF NOT EXISTS registered_customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      auth_user_id TEXT UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      email_normalized TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      delivery_address TEXT NOT NULL DEFAULT '',
      email_verified INTEGER NOT NULL DEFAULT 0,
      account_status TEXT NOT NULL DEFAULT 'Unverified' CHECK(account_status IN ('Unverified', 'Active', 'Suspended')),
      verify_token_hash TEXT NOT NULL DEFAULT '',
      verify_expires_at TEXT,
      reset_token_hash TEXT NOT NULL DEFAULT '',
      reset_expires_at TEXT,
      verified_at TEXT,
      last_login_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER REFERENCES registered_customers(id) ON DELETE CASCADE,
      auth_user_id TEXT UNIQUE,
      email TEXT NOT NULL UNIQUE,
      email_normalized TEXT NOT NULL UNIQUE,
      subscriber_name TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Active', 'Unsubscribed')),
      verification_status INTEGER NOT NULL DEFAULT 0,
      unsubscribe_token TEXT NOT NULL UNIQUE,
      subscribed_at TEXT,
      unsubscribed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_email_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      subscriber_id INTEGER REFERENCES newsletter_subscribers(id) ON DELETE SET NULL,
      subscriber_email TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('sent', 'failed', 'skipped')),
      provider TEXT NOT NULL DEFAULT '',
      error_message TEXT NOT NULL DEFAULT '',
      sent_at TEXT NOT NULL,
      UNIQUE(product_id, subscriber_email)
    );

    CREATE TABLE IF NOT EXISTS search_keywords (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      keyword TEXT NOT NULL,
      keyword_normalized TEXT NOT NULL UNIQUE,
      search_count INTEGER NOT NULL DEFAULT 1,
      last_result_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'No Product Found' CHECK(status IN ('Product Found', 'No Product Found')),
      category_name TEXT NOT NULL DEFAULT '',
      top_product_id INTEGER,
      top_product_name TEXT NOT NULL DEFAULT '',
      first_searched_at TEXT NOT NULL,
      last_searched_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS search_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      keyword TEXT NOT NULL,
      keyword_normalized TEXT NOT NULL,
      result_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'No Product Found' CHECK(status IN ('Product Found', 'No Product Found')),
      category_name TEXT NOT NULL DEFAULT '',
      top_product_id INTEGER,
      top_product_name TEXT NOT NULL DEFAULT '',
      searched_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_search_keywords_count ON search_keywords(search_count DESC, last_searched_at DESC);
    CREATE INDEX IF NOT EXISTS idx_search_events_searched_at ON search_events(searched_at DESC);
    CREATE INDEX IF NOT EXISTS idx_search_events_keyword_norm ON search_events(keyword_normalized);
  `);
  const orderCols = database.prepare("PRAGMA table_info('orders')").all();
  const colNames = new Set(orderCols.map((c) => c.name));
  if (!colNames.has("registered_customer_id")) {
    database.exec("ALTER TABLE orders ADD COLUMN registered_customer_id INTEGER");
  }
  if (!colNames.has("customer_email")) {
    database.exec("ALTER TABLE orders ADD COLUMN customer_email TEXT NOT NULL DEFAULT ''");
  }
}
var db = new Database(DB_PATH);
initSchema(db);
function getDb() {
  return db;
}
var DEFAULT_BRAND_LOGO = "/brand/genie-bazar-logo.png";
var LEGACY_BROKEN_LOGO_PATHS = /* @__PURE__ */ new Set([
  "/api/media/5cf07749-9a4c-4b32-9401-a751e513434e.png"
]);
function normalizeSiteLogo(raw) {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (!trimmed || LEGACY_BROKEN_LOGO_PATHS.has(trimmed)) {
    return DEFAULT_BRAND_LOGO;
  }
  return trimmed;
}
var DEFAULT_SETTINGS = {
  site_name: "GENIE BAZAR",
  site_logo: DEFAULT_BRAND_LOGO,
  announcement_enabled: "true",
  announcement_text: "\u09AC\u09C7\u09B6\u09BF \u0985\u09B0\u09CD\u09A1\u09BE\u09B0 \u0995\u09B0\u09B2\u09C7 \u09B8\u09BE\u09B0\u09BE \u09AC\u09BE\u0982\u09B2\u09BE\u09A6\u09C7\u09B6\u09C7 \u09AB\u09CD\u09B0\u09BF \u09A1\u09C7\u09B2\u09BF\u09AD\u09BE\u09B0\u09BF\u0964",
  whatsapp_number: process.env.WHATSAPP_NUMBER?.trim() || "",
  contact_email: "nozumuddin377@gmail.com",
  contact_phone: "+8801752621122",
  contact_address: "Matargram, Post Office Ichamati 3191, Zakiganj, Sylhet, Bangladesh.",
  about_text: "GENIE BAZAR delivers curated everyday essentials, personal tech, and handcrafted carry goods across Bangladesh with transparent order tracking and dedicated customer support.",
  support_hours: "Sat \u2013 Thu, 9:00 AM \u2013 9:00 PM BST",
  copyright_text: "\xA9 2026 GENIE BAZAR. All rights reserved.",
  currency_symbol: "\u09F3",
  delivery_fee: "80",
  free_delivery_threshold: "2500",
  gaming_zone_locked: "false",
  github_releases_repo: process.env.GITHUB_RELEASES_REPO?.trim() || ""
};
function seedDefaults(database = db) {
  const upsertSetting = database.prepare(
    "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)"
  );
  const seedTx = database.transaction(() => {
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
      upsertSetting.run(key, value);
    }
    const cleanedFlag = database.prepare("SELECT value FROM settings WHERE key = '_demo_shop_cleaned'").get();
    if (cleanedFlag?.value !== "true") {
      const demoProductSlugs = [
        "forest-studio-wireless-anc-headphones",
        "apex-titanium-minimalist-smartwatch",
        "heritage-structured-leather-commuter-tote",
        "nordic-precision-pour-over-electric-kettle"
      ];
      const demoCategorySlugs = [
        "audio-studio",
        "smart-wearables",
        "bags-carry",
        "home-living"
      ];
      const demoHeroTitles = [
        "Curated Everyday Essentials, Delivered Nationwide",
        "Precision Tech & Modern Living"
      ];
      const demoPromoTitles = [
        "Complimentary Nationwide Delivery Above \u09F32,500",
        "New Arrivals: Signature Leather & Acoustic Editions"
      ];
      const delProd = database.prepare("DELETE FROM products WHERE slug = ?");
      for (const slug of demoProductSlugs) {
        delProd.run(slug);
      }
      const delCat = database.prepare("DELETE FROM categories WHERE slug = ?");
      for (const slug of demoCategorySlugs) {
        delCat.run(slug);
      }
      const delHero = database.prepare("DELETE FROM hero_slides WHERE title = ?");
      for (const title of demoHeroTitles) {
        delHero.run(title);
      }
      const delPromo = database.prepare("DELETE FROM promo_slides WHERE title = ?");
      for (const title of demoPromoTitles) {
        delPromo.run(title);
      }
      upsertSetting.run("_demo_shop_cleaned", "true");
    }
    upsertSetting.run("_initial_seed_done", "true");
    const stdCatFlag = database.prepare("SELECT value FROM settings WHERE key = ?").get(STANDARD_CATEGORIES_SEED_KEY);
    if (stdCatFlag?.value !== "true") {
      const existingCats = database.prepare("SELECT slug, name, sort_order FROM categories").all();
      const existingSlugs = new Set(existingCats.map((r) => r.slug.toLowerCase().trim()));
      const existingNames = new Set(existingCats.map((r) => r.name.toLowerCase().trim()));
      let nextOrder = existingCats.reduce((max, r) => Math.max(max, Number(r.sort_order || 0)), 0) + 1;
      const insCat = database.prepare(
        "INSERT OR IGNORE INTO categories (name, slug, description, sort_order, is_active) VALUES (?, ?, ?, ?, 1)"
      );
      for (const c of STANDARD_ECOMMERCE_CATEGORIES) {
        if (!existingSlugs.has(c.slug.toLowerCase()) && !existingNames.has(c.name.toLowerCase())) {
          insCat.run(c.name, c.slug, c.description, nextOrder++);
        }
      }
      database.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run(STANDARD_CATEGORIES_SEED_KEY, "true");
    }
  });
  seedTx();
}
seedDefaults(db);
var kvAuthFailed = false;
function getKvConfig() {
  if (kvAuthFailed) return null;
  const url = process.env.KV_REST_API_URL?.trim() || process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.KV_REST_API_TOKEN?.trim() || process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ""), token };
}
function isEphemeralVercelMode() {
  return Boolean(process.env.VERCEL && !getKvConfig());
}
var loadedKvVersion = "";
async function kvCommand(commands) {
  const cfg = getKvConfig();
  if (!cfg) return [];
  const res = await fetch(`${cfg.url}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(commands)
  });
  if (res.status === 401 || res.status === 403) {
    if (!kvAuthFailed) {
      kvAuthFailed = true;
      console.warn(
        `KV sync disabled: authentication rejected (${res.status}). Check KV_REST_API_URL / KV_REST_API_TOKEN.`
      );
    }
    return [];
  }
  if (!res.ok) {
    throw new Error(`KV sync error (${res.status})`);
  }
  return await res.json();
}
async function syncDbBeforeRead() {
  const cfg = getKvConfig();
  if (!cfg) return;
  try {
    const verResp = await kvCommand([["GET", "geniebazar:sqlite_ver"]]);
    if (kvAuthFailed || verResp.length === 0) return;
    const remoteVer = verResp[0]?.result ? String(verResp[0].result) : "";
    if (!remoteVer) {
      await persistDbAfterWrite();
      return;
    }
    if (remoteVer === loadedKvVersion) {
      return;
    }
    const snapResp = await kvCommand([["GET", "geniebazar:sqlite_v1"]]);
    if (kvAuthFailed || snapResp.length === 0) return;
    const b64 = snapResp[0]?.result ? String(snapResp[0].result) : "";
    if (!b64) return;
    const rawBytes = zlib.gunzipSync(Buffer.from(b64, "base64"));
    try {
      db.close();
    } catch {
    }
    fs.writeFileSync(DB_PATH, rawBytes);
    db = new Database(DB_PATH);
    initSchema(db);
    loadedKvVersion = remoteVer;
  } catch (err) {
    console.warn("KV read sync warning:", err);
  }
}
async function persistDbAfterWrite() {
  const cfg = getKvConfig();
  if (!cfg) return;
  try {
    db.pragma("wal_checkpoint(TRUNCATE)");
    const serialized = db.serialize();
    const tempDb = new Database(serialized);
    tempDb.exec("DELETE FROM media");
    const slimBytes = tempDb.serialize();
    tempDb.close();
    const gzBase64 = zlib.gzipSync(slimBytes).toString("base64");
    const nextVer = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await kvCommand([
      ["SET", "geniebazar:sqlite_v1", gzBase64],
      ["SET", "geniebazar:sqlite_ver", nextVer]
    ]);
    if (!kvAuthFailed) {
      loadedKvVersion = nextVer;
    }
  } catch (err) {
    console.warn("KV write sync warning:", err);
  }
}
async function saveMediaAsset(id, mimeType, buffer) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  db.prepare(
    "INSERT OR REPLACE INTO media (id, mime_type, data, created_at) VALUES (?, ?, ?, ?)"
  ).run(id, mimeType, buffer, now);
  const cfg = getKvConfig();
  if (cfg) {
    try {
      const payload = JSON.stringify({
        mimeType,
        b64: buffer.toString("base64")
      });
      await kvCommand([["SET", `geniebazar:media:${id}`, payload]]);
    } catch (err) {
      console.warn("KV media write warning:", err);
    }
  }
}
async function getMediaAsset(id) {
  const row = db.prepare("SELECT mime_type, data FROM media WHERE id = ?").get(id);
  if (row) {
    return { mimeType: row.mime_type, data: row.data };
  }
  const cfg = getKvConfig();
  if (!cfg) return null;
  try {
    const resp = await kvCommand([["GET", `geniebazar:media:${id}`]]);
    const raw = resp[0]?.result ? String(resp[0].result) : "";
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const data = Buffer.from(parsed.b64, "base64");
    db.prepare(
      "INSERT OR REPLACE INTO media (id, mime_type, data, created_at) VALUES (?, ?, ?, ?)"
    ).run(id, parsed.mimeType, data, (/* @__PURE__ */ new Date()).toISOString());
    return { mimeType: parsed.mimeType, data };
  } catch {
    return null;
  }
}
function normalizePhone(phone) {
  const digits = phone.replace(/[^\d]/g, "");
  if (digits.startsWith("880") && digits.length > 10) {
    return digits.slice(3);
  }
  if (digits.startsWith("0") && digits.length === 11) {
    return digits.slice(1);
  }
  return digits;
}
function slugify(input) {
  return input.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "item";
}
function getRawSettingsMap() {
  const rows = db.prepare("SELECT key, value FROM settings").all();
  const map = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    map[r.key] = r.value;
  }
  return map;
}
function sanitizeCurrencySymbol(raw) {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (!trimmed || /^[\d.,+\-\s]+$/.test(trimmed)) {
    return "\u09F3";
  }
  return trimmed;
}
function getPublicSettings() {
  const m = getRawSettingsMap();
  return {
    site_name: m.site_name || "GENIE BAZAR",
    site_logo: normalizeSiteLogo(m.site_logo),
    announcement_enabled: m.announcement_enabled !== "false",
    announcement_text: m.announcement_text || "",
    contact_email: m.contact_email || "",
    contact_phone: m.contact_phone || "",
    contact_address: m.contact_address || "",
    about_text: m.about_text || "",
    support_hours: m.support_hours || "",
    copyright_text: m.copyright_text || "",
    currency_symbol: sanitizeCurrencySymbol(m.currency_symbol),
    delivery_fee: Number(m.delivery_fee) || 0,
    free_delivery_threshold: Number(m.free_delivery_threshold) || 0,
    gaming_zone_locked: m.gaming_zone_locked === "true"
  };
}
function getAdminSettings() {
  const m = getRawSettingsMap();
  return {
    ...getPublicSettings(),
    whatsapp_number: m.whatsapp_number || "",
    github_releases_repo: m.github_releases_repo !== void 0 ? m.github_releases_repo : process.env.GITHUB_RELEASES_REPO?.trim() || ""
  };
}
function getWhatsAppNumber() {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'whatsapp_number'").get();
  return row ? row.value.trim() : "";
}
function updateSettings(updates) {
  const allowedKeys = [
    "site_name",
    "site_logo",
    "announcement_enabled",
    "announcement_text",
    "whatsapp_number",
    "contact_email",
    "contact_phone",
    "contact_address",
    "about_text",
    "support_hours",
    "copyright_text",
    "currency_symbol",
    "delivery_fee",
    "free_delivery_threshold",
    "gaming_zone_locked",
    "github_releases_repo"
  ];
  const stmt = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  );
  const tx = db.transaction(() => {
    for (const key of allowedKeys) {
      if (updates[key] !== void 0) {
        const value = key === "currency_symbol" ? sanitizeCurrencySymbol(updates[key]) : String(updates[key]);
        stmt.run(key, value);
      }
    }
  });
  tx();
  return getAdminSettings();
}
function mapCategory(row) {
  return {
    id: Number(row.id),
    name: String(row.name),
    slug: String(row.slug),
    description: String(row.description || ""),
    sort_order: Number(row.sort_order || 0),
    is_active: Boolean(row.is_active)
  };
}
function mapHeroSlide(row) {
  return {
    id: Number(row.id),
    title: String(row.title),
    description: String(row.description || ""),
    image_url: String(row.image_url),
    button_text: String(row.button_text || ""),
    button_link: String(row.button_link || ""),
    sort_order: Number(row.sort_order || 0),
    is_active: Boolean(row.is_active)
  };
}
function mapPromoSlide(row) {
  return {
    id: Number(row.id),
    title: String(row.title),
    subtitle: String(row.subtitle || ""),
    image_url: String(row.image_url),
    link_url: String(row.link_url || ""),
    link_text: String(row.link_text || "Explore Offer"),
    sort_order: Number(row.sort_order || 0),
    is_active: Boolean(row.is_active)
  };
}
function parseJsonStringArray(raw) {
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}
function mapProduct(row) {
  return {
    id: Number(row.id),
    name: String(row.name),
    slug: String(row.slug),
    category_id: row.category_id === null ? null : Number(row.category_id),
    category_name: row.category_name ? String(row.category_name) : void 0,
    price: Number(row.price),
    compare_at_price: row.compare_at_price === null || row.compare_at_price === void 0 ? null : Number(row.compare_at_price),
    description: String(row.description || ""),
    details: parseJsonStringArray(row.details),
    images: parseJsonStringArray(row.images),
    stock: Number(row.stock || 0),
    product_type: row.product_type === "external" ? "external" : "direct",
    external_url: String(row.external_url || ""),
    is_featured: Boolean(row.is_featured),
    is_active: Boolean(row.is_active),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at)
  };
}
function listCategories(onlyActive = false) {
  const sql = onlyActive ? "SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC" : "SELECT * FROM categories ORDER BY sort_order ASC, id ASC";
  return db.prepare(sql).all().map(mapCategory);
}
function listHeroSlides(onlyActive = false) {
  const sql = onlyActive ? "SELECT * FROM hero_slides WHERE is_active = 1 ORDER BY sort_order ASC, id ASC" : "SELECT * FROM hero_slides ORDER BY sort_order ASC, id ASC";
  return db.prepare(sql).all().map(mapHeroSlide);
}
function listPromoSlides(onlyActive = false) {
  const sql = onlyActive ? "SELECT * FROM promo_slides WHERE is_active = 1 ORDER BY sort_order ASC, id ASC" : "SELECT * FROM promo_slides ORDER BY sort_order ASC, id ASC";
  return db.prepare(sql).all().map(mapPromoSlide);
}
function listProducts(onlyActive = false) {
  const sql = onlyActive ? `SELECT p.*, c.name AS category_name FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE p.is_active = 1
       ORDER BY p.is_featured DESC, p.id DESC` : `SELECT p.*, c.name AS category_name FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       ORDER BY p.id DESC`;
  return db.prepare(sql).all().map(mapProduct);
}
function getProductById(id) {
  const row = db.prepare(
    `SELECT p.*, c.name AS category_name FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE p.id = ?`
  ).get(id);
  return row ? mapProduct(row) : null;
}
function getOrderRecord(orderId) {
  const orderRow = db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId);
  if (!orderRow) return null;
  const items = db.prepare("SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC").all(orderId);
  const history = db.prepare("SELECT * FROM order_status_history WHERE order_id = ? ORDER BY id ASC").all(orderId);
  return {
    id: Number(orderRow.id),
    order_code: String(orderRow.order_code),
    customer_name: String(orderRow.customer_name),
    customer_phone: String(orderRow.customer_phone),
    delivery_address: String(orderRow.delivery_address),
    order_notes: String(orderRow.order_notes || ""),
    subtotal: Number(orderRow.subtotal),
    delivery_fee: Number(orderRow.delivery_fee),
    total_amount: Number(orderRow.total_amount),
    status: String(orderRow.status),
    created_at: String(orderRow.created_at),
    updated_at: String(orderRow.updated_at),
    items: items.map(
      (i) => ({
        id: Number(i.id),
        order_id: Number(i.order_id),
        product_id: i.product_id === null ? null : Number(i.product_id),
        product_name: String(i.product_name),
        product_image: String(i.product_image || ""),
        unit_price: Number(i.unit_price),
        quantity: Number(i.quantity),
        line_total: Number(i.line_total)
      })
    ),
    history: history.map(
      (h) => ({
        id: Number(h.id),
        order_id: Number(h.order_id),
        status: String(h.status),
        note: String(h.note || ""),
        changed_at: String(h.changed_at)
      })
    )
  };
}
function trackOrderVerified(orderCode, phone) {
  const cleanCode = orderCode.trim().toUpperCase();
  const cleanPhone = normalizePhone(phone);
  if (!cleanCode || !cleanPhone) return null;
  const row = db.prepare(
    "SELECT id FROM orders WHERE UPPER(order_code) = ? AND customer_phone_normalized = ?"
  ).get(cleanCode, cleanPhone);
  if (!row) return null;
  return getOrderRecord(row.id);
}
function verifyOrderForGaming(orderCode) {
  const cleanCode = orderCode.trim().toUpperCase();
  if (cleanCode.length < 4) return null;
  const row = db.prepare("SELECT order_code, status FROM orders WHERE UPPER(order_code) = ?").get(cleanCode);
  if (!row) return null;
  const status = row.status || "Pending";
  return {
    valid: status !== "Cancelled",
    order_code: row.order_code,
    status
  };
}
function listAllOrders(search = "", statusFilter = "") {
  let sql = "SELECT id FROM orders WHERE 1=1";
  const params = [];
  if (statusFilter && statusFilter !== "All") {
    sql += " AND status = ?";
    params.push(statusFilter);
  }
  if (search.trim()) {
    const q = `%${search.trim()}%`;
    sql += " AND (order_code LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ? OR delivery_address LIKE ?)";
    params.push(q, q, q, q);
  }
  sql += " ORDER BY id DESC";
  const rows = db.prepare(sql).all(...params);
  return rows.map((r) => getOrderRecord(r.id)).filter((o) => o !== null);
}
function listCustomers() {
  const rows = db.prepare(
    `SELECT
         customer_phone_normalized,
         MAX(customer_phone) AS customer_phone,
         MAX(customer_name) AS customer_name,
         MAX(delivery_address) AS delivery_address,
         COUNT(*) AS order_count,
         SUM(CASE WHEN status != 'Cancelled' THEN total_amount ELSE 0 END) AS total_spent,
         MAX(created_at) AS last_order_at
       FROM orders
       GROUP BY customer_phone_normalized
       ORDER BY last_order_at DESC`
  ).all();
  return rows.map((r) => ({
    customer_phone: String(r.customer_phone),
    customer_name: String(r.customer_name),
    delivery_address: String(r.delivery_address),
    order_count: Number(r.order_count),
    total_spent: Number(r.total_spent || 0),
    last_order_at: String(r.last_order_at)
  }));
}
function getAdminStats() {
  const orderStats = db.prepare(
    `SELECT
         COUNT(*) AS total_orders,
         SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending_orders,
         SUM(CASE WHEN status = 'Delivered' THEN 1 ELSE 0 END) AS delivered_orders,
         SUM(CASE WHEN status != 'Cancelled' THEN total_amount ELSE 0 END) AS total_revenue,
         COUNT(DISTINCT customer_phone_normalized) AS total_customers
       FROM orders`
  ).get();
  const prodStats = db.prepare(
    `SELECT
         COUNT(*) AS total_products,
         SUM(CASE WHEN product_type = 'direct' AND stock <= 5 THEN 1 ELSE 0 END) AS low_stock_products
       FROM products`
  ).get();
  return {
    total_orders: Number(orderStats.total_orders || 0),
    pending_orders: Number(orderStats.pending_orders || 0),
    delivered_orders: Number(orderStats.delivered_orders || 0),
    total_revenue: Number(orderStats.total_revenue || 0),
    total_products: Number(prodStats.total_products || 0),
    low_stock_products: Number(prodStats.low_stock_products || 0),
    total_customers: Number(orderStats.total_customers || 0)
  };
}
function formatVisitorCode(visitorId) {
  const hash = crypto.createHash("sha256").update(visitorId).digest("hex").slice(0, 6).toUpperCase();
  return `GB-${hash}`;
}
var ANALYTICS_RESET_KEY = "analytics_reset_at";
var DEFAULT_ANALYTICS_RESET_AT = "2026-12-31T16:22:27.000Z";
function resolveEffectiveResetAt(raw) {
  if (raw && typeof raw === "string") {
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) {
      return new Date(parsed).toISOString();
    }
  }
  return DEFAULT_ANALYTICS_RESET_AT;
}
function maxIso(a, b) {
  return a >= b ? a : b;
}
function getAnalyticsResetAt() {
  try {
    const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(ANALYTICS_RESET_KEY);
    return resolveEffectiveResetAt(row?.value);
  } catch {
    return DEFAULT_ANALYTICS_RESET_AT;
  }
}
function resetViewCounter() {
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run(ANALYTICS_RESET_KEY, nowIso);
  return nowIso;
}
function getAnalyticsBoundaries(resetAt) {
  const now = /* @__PURE__ */ new Date();
  const rawOnlineCutoff = new Date(now.getTime() - 60 * 1e3).toISOString();
  const bstOffsetMs = 6 * 60 * 60 * 1e3;
  const bstNow = new Date(now.getTime() + bstOffsetMs);
  const bstMidnight = Date.UTC(
    bstNow.getUTCFullYear(),
    bstNow.getUTCMonth(),
    bstNow.getUTCDate()
  );
  const rawTodayStart = new Date(bstMidnight - bstOffsetMs).toISOString();
  const rawWeekStart = new Date(bstMidnight - 6 * 24 * 60 * 60 * 1e3 - bstOffsetMs).toISOString();
  const rawMonthStart = new Date(bstMidnight - 29 * 24 * 60 * 60 * 1e3 - bstOffsetMs).toISOString();
  const effectiveReset = resolveEffectiveResetAt(resetAt);
  return {
    onlineCutoff: maxIso(rawOnlineCutoff, effectiveReset),
    todayStart: maxIso(rawTodayStart, effectiveReset),
    weekStart: maxIso(rawWeekStart, effectiveReset),
    monthStart: maxIso(rawMonthStart, effectiveReset)
  };
}
function recordVisitorHeartbeat(params) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  db.prepare(
    `INSERT INTO visitor_sessions (
      session_id, visitor_id, first_seen_at, last_seen_at, is_online, current_view, current_game, device_type
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(session_id) DO UPDATE SET
      last_seen_at = excluded.last_seen_at,
      is_online = excluded.is_online,
      current_view = excluded.current_view,
      current_game = excluded.current_game,
      device_type = excluded.device_type`
  ).run(
    params.sessionId,
    params.visitorId,
    now,
    now,
    params.isOnline ? 1 : 0,
    params.currentView,
    params.currentGame,
    params.deviceType
  );
}
function recordPageView(params) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const tx = db.transaction(() => {
    recordVisitorHeartbeat({
      visitorId: params.visitorId,
      sessionId: params.sessionId,
      currentView: params.viewName,
      currentGame: params.viewName === "gaming" ? params.pathDetail : "",
      deviceType: params.deviceType,
      isOnline: true
    });
    db.prepare(
      `INSERT INTO page_views (visitor_id, session_id, view_name, path_detail, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(params.visitorId, params.sessionId, params.viewName, params.pathDetail, now);
  });
  tx();
}
function recordGamePlay(params) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const tx = db.transaction(() => {
    recordVisitorHeartbeat({
      visitorId: params.visitorId,
      sessionId: params.sessionId,
      currentView: "gaming",
      currentGame: params.gameName,
      deviceType: params.deviceType,
      isOnline: true
    });
    db.prepare(
      `INSERT INTO game_plays (
        visitor_id, session_id, game_id, game_name, score, duration_seconds, completed, played_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      params.visitorId,
      params.sessionId,
      params.gameId,
      params.gameName,
      Math.max(0, Math.floor(params.score)),
      Math.max(0, Math.floor(params.durationSeconds)),
      params.completed ? 1 : 0,
      now
    );
  });
  tx();
}
function getPublicAnalyticsSummary() {
  const resetAt = getAnalyticsResetAt();
  const { onlineCutoff, todayStart, weekStart, monthStart } = getAnalyticsBoundaries(resetAt);
  const onlineRow = db.prepare(
    `SELECT COUNT(DISTINCT visitor_id) AS c
       FROM visitor_sessions
       WHERE is_online = 1 AND last_seen_at >= ?`
  ).get(onlineCutoff);
  const totalUniqueRow = db.prepare("SELECT COUNT(DISTINCT visitor_id) AS c FROM visitor_sessions WHERE last_seen_at >= ?").get(resetAt);
  const todayRow = db.prepare(
    "SELECT COUNT(DISTINCT visitor_id) AS c FROM visitor_sessions WHERE last_seen_at >= ?"
  ).get(todayStart);
  const weekRow = db.prepare(
    "SELECT COUNT(DISTINCT visitor_id) AS c FROM visitor_sessions WHERE last_seen_at >= ?"
  ).get(weekStart);
  const monthRow = db.prepare(
    "SELECT COUNT(DISTINCT visitor_id) AS c FROM visitor_sessions WHERE last_seen_at >= ?"
  ).get(monthStart);
  const totalViewsRow = db.prepare("SELECT COUNT(*) AS c FROM page_views WHERE created_at >= ?").get(resetAt);
  const todayViewsRow = db.prepare("SELECT COUNT(*) AS c FROM page_views WHERE created_at >= ?").get(todayStart);
  const totalGamesRow = db.prepare("SELECT COUNT(*) AS c FROM game_plays").get();
  return {
    online_visitors: Number(onlineRow.c || 0),
    total_unique_visitors: Number(totalUniqueRow.c || 0),
    today_visitors: Number(todayRow.c || 0),
    weekly_visitors: Number(weekRow.c || 0),
    monthly_visitors: Number(monthRow.c || 0),
    total_page_views: Number(totalViewsRow.c || 0),
    today_page_views: Number(todayViewsRow.c || 0),
    total_game_plays: Number(totalGamesRow.c || 0)
  };
}
function getAdminAnalytics() {
  const resetAt = getAnalyticsResetAt();
  const summary = getPublicAnalyticsSummary();
  const { onlineCutoff } = getAnalyticsBoundaries(resetAt);
  const activeRows = db.prepare(
    `SELECT session_id, visitor_id, current_view, current_game, device_type, first_seen_at, last_seen_at
       FROM visitor_sessions
       WHERE is_online = 1 AND last_seen_at >= ?
       ORDER BY last_seen_at DESC
       LIMIT 50`
  ).all(onlineCutoff);
  const active_sessions = activeRows.map((r) => ({
    session_id: String(r.session_id),
    visitor_code: formatVisitorCode(String(r.visitor_id)),
    current_view: String(r.current_view || "home"),
    current_game: String(r.current_game || ""),
    device_type: String(r.device_type || "desktop"),
    first_seen_at: String(r.first_seen_at),
    last_seen_at: String(r.last_seen_at)
  }));
  const rawGameStats = db.prepare(
    `SELECT
         game_id,
         COUNT(*) AS total_plays,
         COUNT(DISTINCT visitor_id) AS unique_players,
         COALESCE(MAX(score), 0) AS high_score,
         COALESCE(AVG(duration_seconds), 0) AS avg_duration_seconds,
         MAX(played_at) AS last_played_at
       FROM game_plays
       GROUP BY game_id`
  ).all();
  const activePlayersRows = db.prepare(
    `SELECT current_game, COUNT(DISTINCT visitor_id) AS c
       FROM visitor_sessions
       WHERE is_online = 1 AND last_seen_at >= ? AND current_game != ''
       GROUP BY current_game`
  ).all(onlineCutoff);
  const activeByGameName = /* @__PURE__ */ new Map();
  for (const row of activePlayersRows) {
    activeByGameName.set(String(row.current_game), Number(row.c || 0));
  }
  const statsByGameId = /* @__PURE__ */ new Map();
  for (const row of rawGameStats) {
    statsByGameId.set(String(row.game_id), row);
  }
  const game_stats = GAMING_ZONE_GAMES.map((g) => {
    const r = statsByGameId.get(g.id);
    return {
      game_id: g.id,
      game_name: g.name,
      total_plays: Number(r?.total_plays || 0),
      unique_players: Number(r?.unique_players || 0),
      high_score: Number(r?.high_score || 0),
      avg_duration_seconds: Math.round(Number(r?.avg_duration_seconds || 0)),
      active_players: activeByGameName.get(g.name) || activeByGameName.get(g.id) || 0,
      last_played_at: r?.last_played_at ? String(r.last_played_at) : null
    };
  });
  const pageRows = db.prepare(
    `SELECT
         view_name,
         COUNT(*) AS views,
         COUNT(DISTINCT visitor_id) AS unique_visitors
       FROM page_views
       WHERE created_at >= ?
       GROUP BY view_name
       ORDER BY views DESC`
  ).all(resetAt);
  const page_breakdown = pageRows.map((r) => ({
    view_name: String(r.view_name),
    views: Number(r.views || 0),
    unique_visitors: Number(r.unique_visitors || 0)
  }));
  const daily_traffic = [];
  const bstOffsetMs = 6 * 60 * 60 * 1e3;
  const nowBst = new Date(Date.now() + bstOffsetMs);
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dayUtc = Date.UTC(
      nowBst.getUTCFullYear(),
      nowBst.getUTCMonth(),
      nowBst.getUTCDate() - offset
    );
    const dayStart = new Date(dayUtc - bstOffsetMs).toISOString();
    const dayEnd = new Date(dayUtc + 24 * 60 * 60 * 1e3 - bstOffsetMs).toISOString();
    const labelDate = new Date(dayUtc).toISOString().slice(0, 10);
    const effectiveDayStart = maxIso(dayStart, resetAt);
    const vRow = db.prepare(
      "SELECT COUNT(DISTINCT visitor_id) AS c FROM visitor_sessions WHERE last_seen_at >= ? AND last_seen_at < ?"
    ).get(effectiveDayStart, dayEnd);
    const pvRow = db.prepare(
      "SELECT COUNT(*) AS c FROM page_views WHERE created_at >= ? AND created_at < ?"
    ).get(effectiveDayStart, dayEnd);
    const gpRow = db.prepare(
      "SELECT COUNT(*) AS c FROM game_plays WHERE played_at >= ? AND played_at < ?"
    ).get(dayStart, dayEnd);
    daily_traffic.push({
      date: labelDate,
      visitors: Number(vRow.c || 0),
      page_views: Number(pvRow.c || 0),
      game_plays: Number(gpRow.c || 0)
    });
  }
  const recentPlayRows = db.prepare(
    `SELECT id, visitor_id, game_id, game_name, score, duration_seconds, played_at
       FROM game_plays
       ORDER BY id DESC
       LIMIT 15`
  ).all();
  const recent_game_plays = recentPlayRows.map((r) => ({
    id: Number(r.id),
    visitor_code: formatVisitorCode(String(r.visitor_id)),
    game_id: String(r.game_id),
    game_name: String(r.game_name),
    score: Number(r.score || 0),
    duration_seconds: Number(r.duration_seconds || 0),
    played_at: String(r.played_at)
  }));
  return {
    summary,
    active_sessions,
    game_stats,
    page_breakdown,
    daily_traffic,
    recent_game_plays,
    reset_at: resetAt
  };
}

// server/auth.ts
var RUNTIME_SESSION_SECRET = crypto2.randomBytes(32).toString("hex");
function getSessionSecret() {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret) return envSecret;
  if (isEnvAdminConfigured()) {
    return crypto2.createHmac("sha256", "genie-bazar-env-session").update(`${process.env.ADMIN_EMAIL.trim()}:${process.env.ADMIN_PASSWORD.trim()}`).digest("hex");
  }
  return RUNTIME_SESSION_SECRET;
}
function hashSecret(secret) {
  const salt = crypto2.randomBytes(16).toString("hex");
  const derived = crypto2.scryptSync(secret, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifySecret(secret, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derivedBuf = crypto2.scryptSync(secret, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto2.timingSafeEqual(keyBuf, derivedBuf);
}
function timingSafeTextEqual(a, b) {
  const hashA = crypto2.createHash("sha256").update(a).digest();
  const hashB = crypto2.createHash("sha256").update(b).digest();
  return crypto2.timingSafeEqual(hashA, hashB);
}
function isEnvAdminConfigured() {
  return Boolean(process.env.ADMIN_EMAIL?.trim() && process.env.ADMIN_PASSWORD?.trim());
}
function hasDbAdmin() {
  const row = getDb().prepare("SELECT COUNT(*) AS count FROM admins").get();
  return row.count > 0;
}
function needsAdminBootstrap() {
  return !isEnvAdminConfigured() && !hasDbAdmin();
}
function signSessionToken(payload) {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto2.createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifySessionToken(token) {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto2.createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  if (!timingSafeTextEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    );
    if (!parsed || typeof parsed.exp !== "number" || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
function generateRecoveryKey() {
  return crypto2.randomBytes(12).toString("hex").toUpperCase().match(/.{1,4}/g).join("-");
}
function bootstrapFirstAdmin(email, password) {
  if (!needsAdminBootstrap()) {
    throw new Error("Admin account is already initialized.");
  }
  const normalizedEmail = email.trim().toLowerCase();
  const recoveryKey = generateRecoveryKey();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const insert = getDb().prepare(
    `INSERT INTO admins (email, password_hash, recovery_key_hash, token_version, created_at, updated_at)
     VALUES (?, ?, ?, 1, ?, ?)`
  );
  const result = insert.run(
    normalizedEmail,
    hashSecret(password),
    hashSecret(recoveryKey),
    now,
    now
  );
  const token = signSessionToken({
    sub: Number(result.lastInsertRowid),
    email: normalizedEmail,
    v: 1,
    exp: Date.now() + 1e3 * 60 * 60 * 12,
    mode: "db"
  });
  return { token, email: normalizedEmail, recoveryKey };
}
function authenticateAdmin(email, password) {
  const normalizedEmail = email.trim().toLowerCase();
  if (isEnvAdminConfigured()) {
    const envEmail = process.env.ADMIN_EMAIL.trim().toLowerCase();
    const envPass = process.env.ADMIN_PASSWORD.trim();
    if (timingSafeTextEqual(normalizedEmail, envEmail) && timingSafeTextEqual(password, envPass)) {
      const token2 = signSessionToken({
        sub: 0,
        email: envEmail,
        v: 1,
        exp: Date.now() + 1e3 * 60 * 60 * 12,
        mode: "env"
      });
      return { token: token2, email: envEmail };
    }
    return null;
  }
  const admin = getDb().prepare("SELECT * FROM admins WHERE LOWER(email) = ?").get(normalizedEmail);
  if (!admin) return null;
  if (!verifySecret(password, admin.password_hash)) return null;
  const token = signSessionToken({
    sub: admin.id,
    email: admin.email,
    v: admin.token_version,
    exp: Date.now() + 1e3 * 60 * 60 * 12,
    mode: "db"
  });
  return { token, email: admin.email };
}
function startPasswordReset(email, recoveryKey) {
  const normalizedEmail = email.trim().toLowerCase();
  const cleanKey = recoveryKey.trim();
  const admin = getDb().prepare("SELECT * FROM admins WHERE LOWER(email) = ?").get(normalizedEmail);
  if (!admin) return null;
  const envResetKey = process.env.ADMIN_RESET_KEY?.trim();
  const envResetMatches = envResetKey ? timingSafeTextEqual(cleanKey, envResetKey) : false;
  const dbResetMatches = verifySecret(cleanKey.toUpperCase(), admin.recovery_key_hash) || verifySecret(cleanKey, admin.recovery_key_hash);
  if (!envResetMatches && !dbResetMatches) {
    return null;
  }
  const rawResetToken = crypto2.randomBytes(24).toString("hex");
  const tokenHash = crypto2.createHash("sha256").update(rawResetToken).digest("hex");
  const now = /* @__PURE__ */ new Date();
  const expires = new Date(now.getTime() + 15 * 60 * 1e3);
  getDb().prepare(
    "INSERT INTO password_resets (admin_id, token_hash, expires_at, used, created_at) VALUES (?, ?, ?, 0, ?)"
  ).run(admin.id, tokenHash, expires.toISOString(), now.toISOString());
  return rawResetToken;
}
function completePasswordReset(email, resetToken, newPassword) {
  const normalizedEmail = email.trim().toLowerCase();
  const database = getDb();
  const admin = database.prepare("SELECT * FROM admins WHERE LOWER(email) = ?").get(normalizedEmail);
  if (!admin) return false;
  const tokenHash = crypto2.createHash("sha256").update(resetToken.trim()).digest("hex");
  const resetRow = database.prepare(
    `SELECT * FROM password_resets
       WHERE admin_id = ? AND token_hash = ? AND used = 0
       ORDER BY id DESC LIMIT 1`
  ).get(admin.id, tokenHash);
  if (!resetRow) return false;
  if (new Date(resetRow.expires_at).getTime() < Date.now()) return false;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const tx = database.transaction(() => {
    database.prepare(
      "UPDATE admins SET password_hash = ?, token_version = token_version + 1, updated_at = ? WHERE id = ?"
    ).run(hashSecret(newPassword), now, admin.id);
    database.prepare("UPDATE password_resets SET used = 1 WHERE id = ?").run(resetRow.id);
  });
  tx();
  return true;
}
function changeAdminPassword(adminId, currentPassword, newPassword) {
  const database = getDb();
  const admin = database.prepare("SELECT * FROM admins WHERE id = ?").get(adminId);
  if (!admin) return false;
  if (!verifySecret(currentPassword, admin.password_hash)) return false;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  database.prepare(
    "UPDATE admins SET password_hash = ?, token_version = token_version + 1, updated_at = ? WHERE id = ?"
  ).run(hashSecret(newPassword), now, admin.id);
  return true;
}
function rotateRecoveryKey(adminId) {
  const database = getDb();
  const admin = database.prepare("SELECT * FROM admins WHERE id = ?").get(adminId);
  if (!admin) return null;
  const nextKey = generateRecoveryKey();
  database.prepare("UPDATE admins SET recovery_key_hash = ?, updated_at = ? WHERE id = ?").run(
    hashSecret(nextKey),
    (/* @__PURE__ */ new Date()).toISOString(),
    admin.id
  );
  return nextKey;
}
function requireAdmin(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: "Invalid or expired session" });
    return;
  }
  if (payload.mode === "env") {
    if (!isEnvAdminConfigured()) {
      res.status(401).json({ error: "Session expired" });
      return;
    }
    const envEmail = process.env.ADMIN_EMAIL.trim().toLowerCase();
    if (!timingSafeTextEqual(payload.email, envEmail)) {
      res.status(401).json({ error: "Session expired" });
      return;
    }
    req.admin = { id: 0, email: envEmail, mode: "env" };
    next();
    return;
  }
  const admin = getDb().prepare("SELECT id, email, token_version FROM admins WHERE id = ?").get(payload.sub);
  if (!admin || admin.token_version !== payload.v) {
    res.status(401).json({ error: "Session expired" });
    return;
  }
  req.admin = { id: admin.id, email: admin.email, mode: "db" };
  next();
}

// server/supabaseClient.ts
import { createClient } from "@supabase/supabase-js";
var cachedAdminClient = null;
var cachedAnonClient = null;
function getSupabaseEnv() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "").trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "").trim();
  return { url, anonKey, serviceRoleKey };
}
function detectSupabaseKeyRole(key) {
  if (!key) return "missing";
  if (key.startsWith("sb_publishable_")) return "publishable";
  if (key.startsWith("sb_secret_")) return "secret";
  const parts = key.split(".");
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(
        Buffer.from(parts[1], "base64url").toString("utf8")
      );
      if (payload?.role) return String(payload.role);
    } catch {
    }
  }
  return "unknown";
}
function isServiceRoleKeyMismatched() {
  const { serviceRoleKey } = getSupabaseEnv();
  if (!serviceRoleKey) return false;
  const role = detectSupabaseKeyRole(serviceRoleKey);
  return role === "anon" || role === "publishable";
}
function isSupabaseConfigured() {
  const { url, anonKey, serviceRoleKey } = getSupabaseEnv();
  return Boolean(url && (serviceRoleKey || anonKey));
}
function hasSupabaseServiceRole() {
  const { url, serviceRoleKey } = getSupabaseEnv();
  return Boolean(url && serviceRoleKey && !isServiceRoleKeyMismatched());
}
function getSupabaseAnon() {
  const { url, anonKey } = getSupabaseEnv();
  if (!url || !anonKey) return null;
  if (!cachedAnonClient) {
    cachedAnonClient = createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    });
  }
  return cachedAnonClient;
}
function getSupabaseAdmin() {
  const { url, serviceRoleKey } = getSupabaseEnv();
  if (!url || !serviceRoleKey) {
    throw new Error(
      "Supabase server credentials (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY) are required for database writes."
    );
  }
  if (isServiceRoleKeyMismatched()) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is currently set to an anon/publishable key. Replace it with your Supabase Secret / service_role key from Project Settings \u2192 API."
    );
  }
  if (!cachedAdminClient) {
    cachedAdminClient = createClient(url, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    });
  }
  return cachedAdminClient;
}
function getSupabaseReader() {
  if (hasSupabaseServiceRole()) {
    return getSupabaseAdmin();
  }
  const anon = getSupabaseAnon();
  if (!anon) {
    throw new Error(
      "Supabase configuration is missing (SUPABASE_URL and SUPABASE_ANON_KEY)."
    );
  }
  return anon;
}
var schemaReadyCached = false;
var lastSchemaCheckAt = 0;
var lastSchemaDiagnostic = "";
function getLastSchemaDiagnostic() {
  return lastSchemaDiagnostic;
}
async function isSupabaseSchemaReady(force = false) {
  if (!isSupabaseConfigured()) return false;
  if (schemaReadyCached) return true;
  const now = Date.now();
  if (!force && now - lastSchemaCheckAt < 5e3) {
    return false;
  }
  lastSchemaCheckAt = now;
  if (isServiceRoleKeyMismatched()) {
    lastSchemaDiagnostic = "SUPABASE_SERVICE_ROLE_KEY is set to a Publishable/Anon key instead of the Secret/service_role key.";
    return false;
  }
  try {
    if (hasSupabaseServiceRole()) {
      const admin = getSupabaseAdmin();
      const tables2 = [
        { name: "store_settings", col: "key" },
        { name: "categories", col: "id" },
        { name: "banners", col: "id" },
        { name: "products", col: "id" },
        { name: "orders", col: "id" },
        { name: "admins", col: "id" }
      ];
      const results2 = await Promise.all(
        tables2.map((t) => admin.from(t.name).select(t.col).limit(1))
      );
      const failures2 = results2.map(
        (r, i) => r.error || r.status < 200 || r.status >= 300 ? `${tables2[i].name}: ${r.error?.message || `HTTP ${r.status}`}` : null
      ).filter((x) => Boolean(x));
      if (failures2.length === 0) {
        schemaReadyCached = true;
        lastSchemaDiagnostic = "";
        return true;
      }
      lastSchemaDiagnostic = failures2[0];
      return false;
    }
    const reader = getSupabaseReader();
    const tables = [
      { name: "store_settings", col: "key" },
      { name: "categories", col: "id" },
      { name: "banners", col: "id" },
      { name: "products", col: "id" }
    ];
    const results = await Promise.all(
      tables.map((t) => reader.from(t.name).select(t.col).limit(1))
    );
    const failures = results.map(
      (r, i) => r.error || r.status < 200 || r.status >= 300 ? `${tables[i].name}: ${r.error?.message || `HTTP ${r.status}`}` : null
    ).filter((x) => Boolean(x));
    if (failures.length === 0) {
      schemaReadyCached = true;
      lastSchemaDiagnostic = "";
      return true;
    }
    lastSchemaDiagnostic = failures[0];
  } catch (err) {
    lastSchemaDiagnostic = err instanceof Error ? err.message : "Unable to reach Supabase.";
  }
  return false;
}

// server/supabaseStore.ts
import crypto3 from "crypto";
var DEFAULT_BRAND_LOGO2 = "/brand/genie-bazar-logo.png";
var LEGACY_BROKEN_LOGO_PATHS2 = /* @__PURE__ */ new Set([
  "/api/media/5cf07749-9a4c-4b32-9401-a751e513434e.png"
]);
function normalizeSiteLogo2(raw) {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (!trimmed || LEGACY_BROKEN_LOGO_PATHS2.has(trimmed)) {
    return DEFAULT_BRAND_LOGO2;
  }
  return trimmed;
}
var DEFAULT_SETTINGS2 = {
  site_name: "GENIE BAZAR",
  site_logo: DEFAULT_BRAND_LOGO2,
  announcement_enabled: "true",
  announcement_text: "\u09AC\u09C7\u09B6\u09BF \u0985\u09B0\u09CD\u09A1\u09BE\u09B0 \u0995\u09B0\u09B2\u09C7 \u09B8\u09BE\u09B0\u09BE \u09AC\u09BE\u0982\u09B2\u09BE\u09A6\u09C7\u09B6\u09C7 \u09AB\u09CD\u09B0\u09BF \u09A1\u09C7\u09B2\u09BF\u09AD\u09BE\u09B0\u09BF\u0964",
  whatsapp_number: process.env.WHATSAPP_NUMBER?.trim() || "",
  contact_email: "nozumuddin377@gmail.com",
  contact_phone: "+8801752621122",
  contact_address: "Matargram, Post Office Ichamati 3191, Zakiganj, Sylhet, Bangladesh.",
  about_text: "GENIE BAZAR delivers curated everyday essentials, personal tech, and handcrafted carry goods across Bangladesh with transparent order tracking and dedicated customer support.",
  support_hours: "Sat \u2013 Thu, 9:00 AM \u2013 9:00 PM BST",
  copyright_text: "\xA9 2026 GENIE BAZAR. All rights reserved.",
  currency_symbol: "\u09F3",
  delivery_fee: "80",
  free_delivery_threshold: "2500",
  gaming_zone_locked: "false",
  github_releases_repo: process.env.GITHUB_RELEASES_REPO?.trim() || ""
};
function throwSupabaseError(context, err) {
  const rawMsg = err && typeof err === "object" && "message" in err ? String(err.message) : "Database operation failed.";
  const code = err && typeof err === "object" && "code" in err ? String(err.code) : "";
  console.error(`[Supabase:${context}]`, err);
  if (code === "PGRST205" || code === "42P01" || rawMsg.includes("schema cache") || rawMsg.includes("does not exist")) {
    throw new Error(
      "Supabase database tables are not created yet. Open Supabase Dashboard \u2192 SQL Editor, run supabase/schema.sql, and then click Retry.",
      { cause: err }
    );
  }
  throw new Error(rawMsg, { cause: err });
}
function parseJsonArrayField(val) {
  if (Array.isArray(val)) return val.map(String);
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}
function mapCategory2(row) {
  return {
    id: Number(row.id),
    name: String(row.name),
    slug: String(row.slug),
    description: String(row.description || ""),
    sort_order: Number(row.sort_order || 0),
    is_active: Boolean(row.is_active)
  };
}
function mapHeroSlide2(row) {
  return {
    id: Number(row.id),
    title: String(row.title),
    description: String(row.description || ""),
    image_url: String(row.image_url),
    button_text: String(row.button_text || ""),
    button_link: String(row.button_link || ""),
    sort_order: Number(row.sort_order || 0),
    is_active: Boolean(row.is_active)
  };
}
function mapPromoSlide2(row) {
  return {
    id: Number(row.id),
    title: String(row.title),
    subtitle: String(row.subtitle || row.description || ""),
    image_url: String(row.image_url),
    link_url: String(row.button_link || ""),
    link_text: String(row.button_text || "Explore Offer"),
    sort_order: Number(row.sort_order || 0),
    is_active: Boolean(row.is_active)
  };
}
function mapProduct2(row) {
  const relCat = row.categories;
  return {
    id: Number(row.id),
    name: String(row.name),
    slug: String(row.slug),
    category_id: row.category_id === null || row.category_id === void 0 ? null : Number(row.category_id),
    category_name: relCat?.name ? String(relCat.name) : row.category_name ? String(row.category_name) : void 0,
    price: Number(row.price),
    compare_at_price: row.compare_at_price === null || row.compare_at_price === void 0 ? null : Number(row.compare_at_price),
    description: String(row.description || ""),
    details: parseJsonArrayField(row.details),
    images: parseJsonArrayField(row.images),
    stock: Number(row.stock || 0),
    product_type: row.product_type === "external" ? "external" : "direct",
    external_url: String(row.external_url || ""),
    is_featured: Boolean(row.is_featured),
    is_active: Boolean(row.is_active),
    created_at: String(row.created_at || ""),
    updated_at: String(row.updated_at || "")
  };
}
async function getRawSettingsMap2(includePrivate = false) {
  const client = includePrivate ? getSupabaseAdmin() : getSupabaseReader();
  let query = client.from("store_settings").select("key, value");
  if (!includePrivate) {
    query = query.neq("key", "whatsapp_number").neq("key", "_initial_seed_done").neq("key", "analytics_reset_at");
  }
  const { data, error } = await query;
  if (error) throwSupabaseError("getRawSettingsMap", error);
  const map = { ...DEFAULT_SETTINGS2 };
  if (!includePrivate) {
    delete map.whatsapp_number;
  }
  for (const row of data || []) {
    if (row.key) {
      map[String(row.key)] = String(row.value ?? "");
    }
  }
  return map;
}
function sanitizeCurrencySymbol2(raw) {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (!trimmed || /^[\d.,+\-\s]+$/.test(trimmed)) {
    return "\u09F3";
  }
  return trimmed;
}
async function getPublicSettings2() {
  const m = await getRawSettingsMap2(false);
  return {
    site_name: m.site_name || "GENIE BAZAR",
    site_logo: normalizeSiteLogo2(m.site_logo),
    announcement_enabled: m.announcement_enabled !== "false",
    announcement_text: m.announcement_text || "",
    contact_email: m.contact_email || "",
    contact_phone: m.contact_phone || "",
    contact_address: m.contact_address || "",
    about_text: m.about_text || "",
    support_hours: m.support_hours || "",
    copyright_text: m.copyright_text || "",
    currency_symbol: sanitizeCurrencySymbol2(m.currency_symbol),
    delivery_fee: Number(m.delivery_fee) || 0,
    free_delivery_threshold: Number(m.free_delivery_threshold) || 0,
    gaming_zone_locked: m.gaming_zone_locked === "true"
  };
}
async function getAdminSettings2() {
  const m = await getRawSettingsMap2(true);
  return {
    site_name: m.site_name || "GENIE BAZAR",
    site_logo: normalizeSiteLogo2(m.site_logo),
    announcement_enabled: m.announcement_enabled !== "false",
    announcement_text: m.announcement_text || "",
    contact_email: m.contact_email || "",
    contact_phone: m.contact_phone || "",
    contact_address: m.contact_address || "",
    about_text: m.about_text || "",
    support_hours: m.support_hours || "",
    copyright_text: m.copyright_text || "",
    currency_symbol: sanitizeCurrencySymbol2(m.currency_symbol),
    delivery_fee: Number(m.delivery_fee) || 0,
    free_delivery_threshold: Number(m.free_delivery_threshold) || 0,
    gaming_zone_locked: m.gaming_zone_locked === "true",
    whatsapp_number: m.whatsapp_number || "",
    github_releases_repo: m.github_releases_repo !== void 0 ? m.github_releases_repo : process.env.GITHUB_RELEASES_REPO?.trim() || ""
  };
}
async function getWhatsAppNumber2() {
  const client = getSupabaseAdmin();
  const { data, error } = await client.from("store_settings").select("value").eq("key", "whatsapp_number").maybeSingle();
  if (error) throwSupabaseError("getWhatsAppNumber", error);
  return data?.value ? String(data.value).trim() : DEFAULT_SETTINGS2.whatsapp_number;
}
async function updateSettings2(updates) {
  const allowedKeys = [
    "site_name",
    "site_logo",
    "announcement_enabled",
    "announcement_text",
    "whatsapp_number",
    "contact_email",
    "contact_phone",
    "contact_address",
    "about_text",
    "support_hours",
    "copyright_text",
    "currency_symbol",
    "delivery_fee",
    "free_delivery_threshold",
    "gaming_zone_locked",
    "github_releases_repo"
  ];
  const rows = [];
  const now = (/* @__PURE__ */ new Date()).toISOString();
  for (const key of allowedKeys) {
    if (updates[key] !== void 0) {
      const value = key === "currency_symbol" ? sanitizeCurrencySymbol2(updates[key]) : String(updates[key]);
      rows.push({ key, value, updated_at: now });
    }
  }
  if (rows.length > 0) {
    const client = getSupabaseAdmin();
    const { error } = await client.from("store_settings").upsert(rows, { onConflict: "key" });
    if (error) throwSupabaseError("updateSettings", error);
  }
  return getAdminSettings2();
}
var standardCategoriesPromise = null;
var standardCategoriesSeededMem = false;
async function ensureStandardCategories() {
  if (standardCategoriesSeededMem) return;
  if (!hasSupabaseServiceRole()) return;
  if (standardCategoriesPromise) return standardCategoriesPromise;
  standardCategoriesPromise = (async () => {
    try {
      const client = getSupabaseAdmin();
      const { data: flag } = await client.from("store_settings").select("value").eq("key", STANDARD_CATEGORIES_SEED_KEY).maybeSingle();
      if (flag?.value === "true") {
        standardCategoriesSeededMem = true;
        return;
      }
      const { data: existingRows, error: fetchErr } = await client.from("categories").select("slug, name, sort_order");
      if (fetchErr) return;
      const existingSlugs = new Set(
        (existingRows || []).map((r) => String(r.slug || "").toLowerCase().trim())
      );
      const existingNames = new Set(
        (existingRows || []).map((r) => String(r.name || "").toLowerCase().trim())
      );
      let nextOrder = (existingRows || []).reduce(
        (max, r) => Math.max(max, Number(r.sort_order || 0)),
        0
      ) + 1;
      const toInsert = STANDARD_ECOMMERCE_CATEGORIES.filter(
        (c) => !existingSlugs.has(c.slug.toLowerCase()) && !existingNames.has(c.name.toLowerCase())
      ).map((c) => ({
        name: c.name,
        slug: c.slug,
        description: c.description,
        sort_order: nextOrder++,
        is_active: true
      }));
      if (toInsert.length > 0) {
        const { error: insErr } = await client.from("categories").insert(toInsert);
        if (insErr) return;
      }
      await client.from("store_settings").upsert(
        {
          key: STANDARD_CATEGORIES_SEED_KEY,
          value: "true",
          updated_at: (/* @__PURE__ */ new Date()).toISOString()
        },
        { onConflict: "key" }
      );
      standardCategoriesSeededMem = true;
    } catch {
    } finally {
      standardCategoriesPromise = null;
    }
  })();
  return standardCategoriesPromise;
}
async function listCategories2(onlyActive = false) {
  await ensureStandardCategories();
  const client = onlyActive ? getSupabaseReader() : getSupabaseAdmin();
  let query = client.from("categories").select("*").order("sort_order", { ascending: true }).order("id", { ascending: true });
  if (onlyActive) {
    query = query.eq("is_active", true);
  }
  const { data, error } = await query;
  if (error) throwSupabaseError("listCategories", error);
  return (data || []).map((r) => mapCategory2(r));
}
async function createCategory(name, description, isActive) {
  const client = getSupabaseAdmin();
  let slug = slugify(name);
  const { data: existing } = await client.from("categories").select("id").eq("slug", slug).maybeSingle();
  if (existing) {
    slug = `${slug}-${Date.now().toString(36)}`;
  }
  const { data: maxRow } = await client.from("categories").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const nextOrder = Number(maxRow?.sort_order || 0) + 1;
  const { error } = await client.from("categories").insert({
    name,
    slug,
    description,
    sort_order: nextOrder,
    is_active: isActive
  });
  if (error) throwSupabaseError("createCategory", error);
  return listCategories2(false);
}
async function updateCategory(id, name, description, isActive) {
  const client = getSupabaseAdmin();
  const { error } = await client.from("categories").update({
    name,
    description,
    is_active: isActive,
    updated_at: (/* @__PURE__ */ new Date()).toISOString()
  }).eq("id", id);
  if (error) throwSupabaseError("updateCategory", error);
  return listCategories2(false);
}
async function deleteCategory(id) {
  const client = getSupabaseAdmin();
  const { error } = await client.from("categories").delete().eq("id", id);
  if (error) throwSupabaseError("deleteCategory", error);
  return listCategories2(false);
}
async function listHeroSlides2(onlyActive = false) {
  const client = onlyActive ? getSupabaseReader() : getSupabaseAdmin();
  let query = client.from("banners").select("*").eq("banner_type", "hero").order("sort_order", { ascending: true }).order("id", { ascending: true });
  if (onlyActive) {
    query = query.eq("is_active", true);
  }
  const { data, error } = await query;
  if (error) throwSupabaseError("listHeroSlides", error);
  return (data || []).map((r) => mapHeroSlide2(r));
}
async function createHeroSlide(input) {
  const client = getSupabaseAdmin();
  const { data: maxRow } = await client.from("banners").select("sort_order").eq("banner_type", "hero").order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { error } = await client.from("banners").insert({
    banner_type: "hero",
    title: input.title,
    subtitle: "",
    description: input.description,
    image_url: input.image_url,
    button_text: input.button_text,
    button_link: input.button_link,
    sort_order: Number(maxRow?.sort_order || 0) + 1,
    is_active: input.is_active
  });
  if (error) throwSupabaseError("createHeroSlide", error);
  return listHeroSlides2(false);
}
async function updateHeroSlide(id, input) {
  const client = getSupabaseAdmin();
  const { error } = await client.from("banners").update({
    title: input.title,
    description: input.description,
    image_url: input.image_url,
    button_text: input.button_text,
    button_link: input.button_link,
    is_active: input.is_active,
    updated_at: (/* @__PURE__ */ new Date()).toISOString()
  }).eq("id", id).eq("banner_type", "hero");
  if (error) throwSupabaseError("updateHeroSlide", error);
  return listHeroSlides2(false);
}
async function deleteHeroSlide(id) {
  const client = getSupabaseAdmin();
  const { error } = await client.from("banners").delete().eq("id", id).eq("banner_type", "hero");
  if (error) throwSupabaseError("deleteHeroSlide", error);
  return listHeroSlides2(false);
}
async function reorderHeroSlides(ids) {
  const client = getSupabaseAdmin();
  for (let i = 0; i < ids.length; i += 1) {
    if (!Number.isInteger(ids[i])) continue;
    const { error } = await client.from("banners").update({ sort_order: i + 1, updated_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", ids[i]).eq("banner_type", "hero");
    if (error) throwSupabaseError("reorderHeroSlides", error);
  }
  return listHeroSlides2(false);
}
async function listPromoSlides2(onlyActive = false) {
  const client = onlyActive ? getSupabaseReader() : getSupabaseAdmin();
  let query = client.from("banners").select("*").eq("banner_type", "promo").order("sort_order", { ascending: true }).order("id", { ascending: true });
  if (onlyActive) {
    query = query.eq("is_active", true);
  }
  const { data, error } = await query;
  if (error) throwSupabaseError("listPromoSlides", error);
  return (data || []).map((r) => mapPromoSlide2(r));
}
async function createPromoSlide(input) {
  const client = getSupabaseAdmin();
  const { data: maxRow } = await client.from("banners").select("sort_order").eq("banner_type", "promo").order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { error } = await client.from("banners").insert({
    banner_type: "promo",
    title: input.title,
    subtitle: input.subtitle,
    description: input.subtitle,
    image_url: input.image_url,
    button_text: input.link_text,
    button_link: input.link_url,
    sort_order: Number(maxRow?.sort_order || 0) + 1,
    is_active: input.is_active
  });
  if (error) throwSupabaseError("createPromoSlide", error);
  return listPromoSlides2(false);
}
async function updatePromoSlide(id, input) {
  const client = getSupabaseAdmin();
  const { error } = await client.from("banners").update({
    title: input.title,
    subtitle: input.subtitle,
    description: input.subtitle,
    image_url: input.image_url,
    button_text: input.link_text,
    button_link: input.link_url,
    is_active: input.is_active,
    updated_at: (/* @__PURE__ */ new Date()).toISOString()
  }).eq("id", id).eq("banner_type", "promo");
  if (error) throwSupabaseError("updatePromoSlide", error);
  return listPromoSlides2(false);
}
async function deletePromoSlide(id) {
  const client = getSupabaseAdmin();
  const { error } = await client.from("banners").delete().eq("id", id).eq("banner_type", "promo");
  if (error) throwSupabaseError("deletePromoSlide", error);
  return listPromoSlides2(false);
}
async function reorderPromoSlides(ids) {
  const client = getSupabaseAdmin();
  for (let i = 0; i < ids.length; i += 1) {
    if (!Number.isInteger(ids[i])) continue;
    const { error } = await client.from("banners").update({ sort_order: i + 1, updated_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", ids[i]).eq("banner_type", "promo");
    if (error) throwSupabaseError("reorderPromoSlides", error);
  }
  return listPromoSlides2(false);
}
async function listProducts2(onlyActive = false) {
  const client = onlyActive ? getSupabaseReader() : getSupabaseAdmin();
  let query = client.from("products").select("*, categories(name)");
  if (onlyActive) {
    query = query.eq("is_active", true).order("is_featured", { ascending: false }).order("id", { ascending: false });
  } else {
    query = query.order("id", { ascending: false });
  }
  const { data, error } = await query;
  if (error) throwSupabaseError("listProducts", error);
  return (data || []).map((r) => mapProduct2(r));
}
async function getProductById2(id, onlyActive = false) {
  const client = onlyActive ? getSupabaseReader() : getSupabaseAdmin();
  let query = client.from("products").select("*, categories(name)").eq("id", id);
  if (onlyActive) {
    query = query.eq("is_active", true);
  }
  const { data, error } = await query.maybeSingle();
  if (error) throwSupabaseError("getProductById", error);
  return data ? mapProduct2(data) : null;
}
async function createProduct(input) {
  const client = getSupabaseAdmin();
  let slug = slugify(input.name);
  const { data: existing } = await client.from("products").select("id").eq("slug", slug).maybeSingle();
  if (existing) {
    slug = `${slug}-${Date.now().toString(36)}`;
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const { error } = await client.from("products").insert({
    name: input.name,
    slug,
    category_id: input.category_id,
    price: input.price,
    compare_at_price: input.compare_at_price,
    description: input.description,
    details: input.details,
    images: input.images,
    stock: input.stock,
    product_type: input.product_type,
    external_url: input.external_url,
    is_featured: input.is_featured,
    is_active: input.is_active,
    created_at: now,
    updated_at: now
  });
  if (error) throwSupabaseError("createProduct", error);
  const [products, stats] = await Promise.all([listProducts2(false), getAdminStats2()]);
  return { products, stats };
}
async function updateProduct(id, input) {
  const client = getSupabaseAdmin();
  const { error } = await client.from("products").update({
    name: input.name,
    category_id: input.category_id,
    price: input.price,
    compare_at_price: input.compare_at_price,
    description: input.description,
    details: input.details,
    images: input.images,
    stock: input.stock,
    product_type: input.product_type,
    external_url: input.external_url,
    is_featured: input.is_featured,
    is_active: input.is_active,
    updated_at: (/* @__PURE__ */ new Date()).toISOString()
  }).eq("id", id);
  if (error) throwSupabaseError("updateProduct", error);
  const [products, stats] = await Promise.all([listProducts2(false), getAdminStats2()]);
  return { products, stats };
}
async function updateProductStock(id, stock) {
  const client = getSupabaseAdmin();
  const { error } = await client.from("products").update({ stock, updated_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", id);
  if (error) throwSupabaseError("updateProductStock", error);
  const [products, stats] = await Promise.all([listProducts2(false), getAdminStats2()]);
  return { products, stats };
}
async function deleteProduct(id) {
  const client = getSupabaseAdmin();
  const { error } = await client.from("products").delete().eq("id", id);
  if (error) throwSupabaseError("deleteProduct", error);
  const [products, stats] = await Promise.all([listProducts2(false), getAdminStats2()]);
  return { products, stats };
}
function mapOrderRow(row, items, history) {
  return {
    id: Number(row.id),
    order_code: String(row.order_code),
    customer_name: String(row.customer_name),
    customer_phone: String(row.customer_phone),
    delivery_address: String(row.delivery_address),
    order_notes: String(row.order_notes || ""),
    subtotal: Number(row.subtotal),
    delivery_fee: Number(row.delivery_fee),
    total_amount: Number(row.total_amount),
    status: String(row.status),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    items: items.map(
      (i) => ({
        id: Number(i.id),
        order_id: Number(i.order_id),
        product_id: i.product_id === null || i.product_id === void 0 ? null : Number(i.product_id),
        product_name: String(i.product_name),
        product_image: String(i.product_image || ""),
        unit_price: Number(i.unit_price),
        quantity: Number(i.quantity),
        line_total: Number(i.line_total)
      })
    ),
    history: history.map(
      (h) => ({
        id: Number(h.id),
        order_id: Number(h.order_id),
        status: String(h.status),
        note: String(h.note || ""),
        changed_at: String(h.changed_at)
      })
    )
  };
}
async function getOrderRecord2(orderId) {
  const client = getSupabaseAdmin();
  const { data: orderRow, error } = await client.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (error) throwSupabaseError("getOrderRecord", error);
  if (!orderRow) return null;
  const [itemsRes, historyRes] = await Promise.all([
    client.from("order_items").select("*").eq("order_id", orderId).order("id", { ascending: true }),
    client.from("order_status_history").select("*").eq("order_id", orderId).order("id", { ascending: true })
  ]);
  if (itemsRes.error) throwSupabaseError("getOrderRecord.items", itemsRes.error);
  if (historyRes.error) throwSupabaseError("getOrderRecord.history", historyRes.error);
  return mapOrderRow(
    orderRow,
    itemsRes.data || [],
    historyRes.data || []
  );
}
async function createOrder(input) {
  const client = getSupabaseAdmin();
  let orderCode = input.orderCodeGenerator();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data: dup } = await client.from("orders").select("id").eq("order_code", orderCode).maybeSingle();
    if (!dup) break;
    orderCode = input.orderCodeGenerator();
  }
  const { data: orderId, error } = await client.rpc("create_geniebazar_order", {
    p_order_code: orderCode,
    p_customer_name: input.customerName,
    p_customer_phone: input.customerPhone,
    p_customer_phone_normalized: input.normalizedPhone,
    p_delivery_address: input.deliveryAddress,
    p_order_notes: input.orderNotes,
    p_items: input.items,
    p_delivery_fee: input.deliveryFee,
    p_free_delivery_threshold: input.freeDeliveryThreshold
  });
  if (error) {
    const errMsg = String(error.message || "");
    if (!/external partner link/i.test(errMsg)) {
      throw new Error(errMsg || "Unable to place order.");
    }
    const qtyByProduct = /* @__PURE__ */ new Map();
    for (const rawItem of input.items) {
      const pid = Number(rawItem.product_id);
      const qty = Math.floor(Number(rawItem.quantity));
      if (!Number.isFinite(pid) || pid <= 0 || !Number.isFinite(qty) || qty <= 0 || qty > 99) {
        throw new Error("Invalid cart item quantity.");
      }
      const nextQty = (qtyByProduct.get(pid) || 0) + qty;
      if (nextQty > 99) {
        throw new Error("Invalid cart item quantity.");
      }
      qtyByProduct.set(pid, nextQty);
    }
    if (qtyByProduct.size === 0) {
      throw new Error("Your cart is empty.");
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const productIds = Array.from(qtyByProduct.keys());
    const { data: fetchedProducts, error: productsErr } = await client.from("products").select("id, name, price, stock, is_active, images").in("id", productIds);
    if (productsErr) throwSupabaseError("createOrder.fallbackProducts", productsErr);
    const productMap = /* @__PURE__ */ new Map();
    for (const row of fetchedProducts || []) {
      productMap.set(Number(row.id), row);
    }
    let subtotal = 0;
    const lineItems = [];
    for (const [productId, qty] of qtyByProduct.entries()) {
      const prod = productMap.get(productId);
      if (!prod || !prod.is_active) {
        throw new Error("One of the selected products is no longer available.");
      }
      const name = String(prod.name || "Product");
      const price = Number(prod.price);
      const stock = Number(prod.stock);
      if (!Number.isFinite(price) || price < 0) {
        throw new Error(`Invalid price for "${name}".`);
      }
      if (!Number.isFinite(stock) || stock < qty) {
        throw new Error(`Only ${Math.max(0, stock)} unit(s) left in stock for "${name}".`);
      }
      const imagesArr = Array.isArray(prod.images) ? prod.images : [];
      const firstImage = typeof imagesArr[0] === "string" ? imagesArr[0] : "";
      const lineTotal = Number((price * qty).toFixed(2));
      subtotal += lineTotal;
      lineItems.push({
        product_id: productId,
        product_name: name,
        product_image: firstImage,
        unit_price: price,
        quantity: qty,
        line_total: lineTotal,
        expected_stock: stock
      });
    }
    subtotal = Number(subtotal.toFixed(2));
    const qualifiesFree = input.freeDeliveryThreshold > 0 && subtotal >= input.freeDeliveryThreshold;
    const deliveryFee = qualifiesFree ? 0 : Math.max(0, Number(input.deliveryFee || 0));
    const totalAmount = Number((subtotal + deliveryFee).toFixed(2));
    const decremented = [];
    const rollbackStock = async () => {
      for (const dec of decremented) {
        const { data: latest } = await client.from("products").select("stock").eq("id", dec.product_id).maybeSingle();
        if (latest) {
          await client.from("products").update({ stock: Number(latest.stock) + dec.quantity, updated_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", dec.product_id);
        }
      }
    };
    try {
      for (const item of lineItems) {
        let updated = false;
        let currentExpected = item.expected_stock;
        for (let retry = 0; retry < 2; retry += 1) {
          if (currentExpected < item.quantity) {
            throw new Error(
              `Only ${Math.max(0, currentExpected)} unit(s) left in stock for "${item.product_name}".`
            );
          }
          const nextStock = currentExpected - item.quantity;
          const { data: updatedRows, error: decErr } = await client.from("products").update({ stock: nextStock, updated_at: nowIso }).eq("id", item.product_id).eq("stock", currentExpected).select("id, stock");
          if (decErr) throwSupabaseError("createOrder.decrementStock", decErr);
          if (updatedRows && updatedRows.length > 0) {
            decremented.push({
              product_id: item.product_id,
              quantity: item.quantity,
              new_stock: nextStock
            });
            updated = true;
            break;
          }
          const { data: fresh } = await client.from("products").select("stock").eq("id", item.product_id).maybeSingle();
          if (!fresh) {
            throw new Error("One of the selected products is no longer available.");
          }
          currentExpected = Number(fresh.stock);
        }
        if (!updated) {
          throw new Error(
            `Stock changed while placing your order for "${item.product_name}". Please try again.`
          );
        }
      }
      const { data: existingCust, error: custLookupErr } = await client.from("customers").select("id, order_count, total_spent").eq("customer_phone_normalized", input.normalizedPhone).maybeSingle();
      if (custLookupErr) throwSupabaseError("createOrder.custLookup", custLookupErr);
      let customerId;
      if (existingCust) {
        customerId = Number(existingCust.id);
        const { error: custUpdateErr } = await client.from("customers").update({
          customer_name: input.customerName,
          customer_phone: input.customerPhone,
          delivery_address: input.deliveryAddress,
          order_count: Number(existingCust.order_count || 0) + 1,
          total_spent: Number((Number(existingCust.total_spent || 0) + totalAmount).toFixed(2)),
          last_order_at: nowIso,
          updated_at: nowIso
        }).eq("id", customerId);
        if (custUpdateErr) throwSupabaseError("createOrder.custUpdate", custUpdateErr);
      } else {
        const { data: newCust, error: custInsertErr } = await client.from("customers").insert({
          customer_name: input.customerName,
          customer_phone: input.customerPhone,
          customer_phone_normalized: input.normalizedPhone,
          delivery_address: input.deliveryAddress,
          order_count: 1,
          total_spent: totalAmount,
          last_order_at: nowIso,
          created_at: nowIso,
          updated_at: nowIso
        }).select("id").single();
        if (custInsertErr) throwSupabaseError("createOrder.custInsert", custInsertErr);
        customerId = Number(newCust.id);
      }
      const { data: newOrder, error: orderInsertErr } = await client.from("orders").insert({
        order_code: orderCode,
        customer_id: customerId,
        customer_name: input.customerName,
        customer_phone: input.customerPhone,
        customer_phone_normalized: input.normalizedPhone,
        delivery_address: input.deliveryAddress,
        order_notes: input.orderNotes || "",
        subtotal,
        delivery_fee: deliveryFee,
        total_amount: totalAmount,
        status: "Pending",
        created_at: nowIso,
        updated_at: nowIso
      }).select("id").single();
      if (orderInsertErr) throwSupabaseError("createOrder.orderInsert", orderInsertErr);
      const fallbackOrderId = Number(newOrder.id);
      const { error: itemsInsertErr } = await client.from("order_items").insert(
        lineItems.map((item) => ({
          order_id: fallbackOrderId,
          product_id: item.product_id,
          product_name: item.product_name,
          product_image: item.product_image,
          unit_price: item.unit_price,
          quantity: item.quantity,
          line_total: item.line_total
        }))
      );
      if (itemsInsertErr) {
        await client.from("orders").delete().eq("id", fallbackOrderId);
        throwSupabaseError("createOrder.itemsInsert", itemsInsertErr);
      }
      await client.from("order_status_history").insert({
        order_id: fallbackOrderId,
        status: "Pending",
        note: "Order placed on website checkout",
        changed_at: nowIso
      });
      const created2 = await getOrderRecord2(fallbackOrderId);
      if (!created2) {
        throw new Error("Order created but could not be loaded.");
      }
      return created2;
    } catch (fallbackErr) {
      await rollbackStock();
      throw fallbackErr;
    }
  }
  const created = await getOrderRecord2(Number(orderId));
  if (!created) {
    throw new Error("Order created but could not be loaded.");
  }
  return created;
}
async function trackOrderVerified2(orderCode, phone) {
  const cleanCode = orderCode.trim().toUpperCase();
  const cleanPhone = normalizePhone(phone);
  if (!cleanCode || !cleanPhone) return null;
  const client = getSupabaseAdmin();
  const { data, error } = await client.from("orders").select("id").ilike("order_code", cleanCode).eq("customer_phone_normalized", cleanPhone).maybeSingle();
  if (error) throwSupabaseError("trackOrderVerified", error);
  if (!data) return null;
  return getOrderRecord2(Number(data.id));
}
async function verifyOrderForGaming2(orderCode) {
  const cleanCode = orderCode.trim().toUpperCase();
  if (cleanCode.length < 4) return null;
  const client = getSupabaseAdmin();
  const { data, error } = await client.from("orders").select("order_code, status").ilike("order_code", cleanCode).maybeSingle();
  if (error) throwSupabaseError("verifyOrderForGaming", error);
  if (!data) return null;
  const status = data.status || "Pending";
  return {
    valid: status !== "Cancelled",
    order_code: String(data.order_code),
    status
  };
}
async function listAllOrders2(search = "", statusFilter = "") {
  const client = getSupabaseAdmin();
  let query = client.from("orders").select("*").order("id", { ascending: false });
  if (statusFilter && statusFilter !== "All") {
    query = query.eq("status", statusFilter);
  }
  if (search.trim()) {
    const q = search.trim().replace(/[,%()]/g, "");
    if (q) {
      query = query.or(
        `order_code.ilike.%${q}%,customer_name.ilike.%${q}%,customer_phone.ilike.%${q}%,delivery_address.ilike.%${q}%`
      );
    }
  }
  const { data: ordersData, error } = await query;
  if (error) throwSupabaseError("listAllOrders", error);
  const rows = ordersData || [];
  if (rows.length === 0) return [];
  const orderIds = rows.map((r) => Number(r.id));
  const [itemsRes, historyRes] = await Promise.all([
    client.from("order_items").select("*").in("order_id", orderIds).order("id", { ascending: true }),
    client.from("order_status_history").select("*").in("order_id", orderIds).order("id", { ascending: true })
  ]);
  if (itemsRes.error) throwSupabaseError("listAllOrders.items", itemsRes.error);
  if (historyRes.error) throwSupabaseError("listAllOrders.history", historyRes.error);
  const itemsByOrder = /* @__PURE__ */ new Map();
  for (const item of itemsRes.data || []) {
    const oid = Number(item.order_id);
    if (!itemsByOrder.has(oid)) itemsByOrder.set(oid, []);
    itemsByOrder.get(oid).push(item);
  }
  const historyByOrder = /* @__PURE__ */ new Map();
  for (const h of historyRes.data || []) {
    const oid = Number(h.order_id);
    if (!historyByOrder.has(oid)) historyByOrder.set(oid, []);
    historyByOrder.get(oid).push(h);
  }
  return rows.map(
    (r) => mapOrderRow(
      r,
      itemsByOrder.get(Number(r.id)) || [],
      historyByOrder.get(Number(r.id)) || []
    )
  );
}
async function updateOrderStatus(orderId, status, note = "") {
  const client = getSupabaseAdmin();
  const { error } = await client.rpc("update_geniebazar_order_status", {
    p_order_id: orderId,
    p_status: status,
    p_note: note
  });
  if (error) {
    throw new Error(error.message || "Unable to update order status.");
  }
  const [order, orders, stats] = await Promise.all([
    getOrderRecord2(orderId),
    listAllOrders2(),
    getAdminStats2()
  ]);
  if (!order) {
    throw new Error("Order not found.");
  }
  return { order, orders, stats };
}
async function listCustomers2() {
  const client = getSupabaseAdmin();
  const { data, error } = await client.from("customers").select("*").order("last_order_at", { ascending: false, nullsFirst: false });
  if (error) throwSupabaseError("listCustomers", error);
  return (data || []).map((r) => ({
    customer_phone: String(r.customer_phone),
    customer_name: String(r.customer_name),
    delivery_address: String(r.delivery_address),
    order_count: Number(r.order_count || 0),
    total_spent: Number(r.total_spent || 0),
    last_order_at: String(r.last_order_at || r.created_at || "")
  }));
}
async function getAdminStats2() {
  const client = getSupabaseAdmin();
  const [ordersRes, productsRes, customersRes] = await Promise.all([
    client.from("orders").select("status, total_amount"),
    client.from("products").select("product_type, stock"),
    client.from("customers").select("id", { count: "exact", head: true })
  ]);
  if (ordersRes.error) throwSupabaseError("getAdminStats.orders", ordersRes.error);
  if (productsRes.error) throwSupabaseError("getAdminStats.products", productsRes.error);
  if (customersRes.error) throwSupabaseError("getAdminStats.customers", customersRes.error);
  const orders = ordersRes.data || [];
  const products = productsRes.data || [];
  let pending = 0;
  let delivered = 0;
  let revenue = 0;
  for (const o of orders) {
    if (o.status === "Pending") pending += 1;
    if (o.status === "Delivered") delivered += 1;
    if (o.status !== "Cancelled") revenue += Number(o.total_amount || 0);
  }
  const lowStock = products.filter(
    (p) => p.product_type === "direct" && Number(p.stock || 0) <= 5
  ).length;
  return {
    total_orders: orders.length,
    pending_orders: pending,
    delivered_orders: delivered,
    total_revenue: Number(revenue.toFixed(2)),
    total_products: products.length,
    low_stock_products: lowStock,
    total_customers: Number(customersRes.count || 0)
  };
}
async function saveMediaAsset2(id, mimeType, buffer) {
  const client = getSupabaseAdmin();
  const { error } = await client.from("media").upsert(
    {
      id,
      mime_type: mimeType,
      data_base64: buffer.toString("base64"),
      created_at: (/* @__PURE__ */ new Date()).toISOString()
    },
    { onConflict: "id" }
  );
  if (error) throwSupabaseError("saveMediaAsset", error);
}
async function getMediaAsset2(id) {
  const client = getSupabaseReader();
  const { data, error } = await client.from("media").select("mime_type, data_base64").eq("id", id).maybeSingle();
  if (error) throwSupabaseError("getMediaAsset", error);
  if (!data) return null;
  return {
    mimeType: String(data.mime_type),
    data: Buffer.from(String(data.data_base64), "base64")
  };
}
async function hasDbAdmin2() {
  if (!hasSupabaseServiceRole()) return false;
  const client = getSupabaseAdmin();
  const { count, error } = await client.from("admins").select("id", { count: "exact", head: true });
  if (error) throwSupabaseError("hasDbAdmin", error);
  return Number(count || 0) > 0;
}
async function needsAdminBootstrap2() {
  if (isEnvAdminConfigured()) return false;
  if (!hasSupabaseServiceRole()) return false;
  return !await hasDbAdmin2();
}
async function bootstrapFirstAdmin2(email, password) {
  if (!await needsAdminBootstrap2()) {
    throw new Error("Admin account is already initialized.");
  }
  const normalizedEmail = email.trim().toLowerCase();
  const recoveryKey = generateRecoveryKey();
  const client = getSupabaseAdmin();
  let authUserId = null;
  try {
    const createdUser = await client.auth.admin.createUser({
      email: normalizedEmail,
      password,
      email_confirm: true
    });
    if (createdUser.data?.user?.id) {
      authUserId = createdUser.data.user.id;
    }
  } catch {
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const { data, error } = await client.from("admins").insert({
    auth_user_id: authUserId,
    email: normalizedEmail,
    password_hash: hashSecret(password),
    recovery_key_hash: hashSecret(recoveryKey),
    token_version: 1,
    is_active: true,
    created_at: now,
    updated_at: now
  }).select("id").single();
  if (error) throwSupabaseError("bootstrapFirstAdmin", error);
  const token = signSessionToken({
    sub: Number(data.id),
    email: normalizedEmail,
    v: 1,
    exp: Date.now() + 1e3 * 60 * 60 * 12,
    mode: "db"
  });
  return { token, email: normalizedEmail, recoveryKey };
}
async function authenticateAdmin2(email, password) {
  const normalizedEmail = email.trim().toLowerCase();
  if (isEnvAdminConfigured()) {
    const envEmail = process.env.ADMIN_EMAIL.trim().toLowerCase();
    const envPass = process.env.ADMIN_PASSWORD.trim();
    if (timingSafeTextEqual(normalizedEmail, envEmail) && timingSafeTextEqual(password, envPass)) {
      const token2 = signSessionToken({
        sub: 0,
        email: envEmail,
        v: 1,
        exp: Date.now() + 1e3 * 60 * 60 * 12,
        mode: "env"
      });
      return { token: token2, email: envEmail };
    }
    return null;
  }
  const client = getSupabaseAdmin();
  const { data, error } = await client.from("admins").select("*").ilike("email", normalizedEmail).eq("is_active", true).maybeSingle();
  if (error) throwSupabaseError("authenticateAdmin", error);
  const admin = data;
  if (!admin) return null;
  let valid = verifySecret(password, admin.password_hash);
  if (!valid) {
    const anon = getSupabaseAnon();
    if (anon) {
      const authRes = await anon.auth.signInWithPassword({
        email: normalizedEmail,
        password
      });
      if (!authRes.error && authRes.data?.user) {
        valid = true;
        await client.from("admins").update({
          auth_user_id: authRes.data.user.id,
          password_hash: hashSecret(password),
          updated_at: (/* @__PURE__ */ new Date()).toISOString()
        }).eq("id", admin.id);
      }
    }
  }
  if (!valid) return null;
  const token = signSessionToken({
    sub: admin.id,
    email: admin.email,
    v: admin.token_version,
    exp: Date.now() + 1e3 * 60 * 60 * 12,
    mode: "db"
  });
  return { token, email: admin.email };
}
async function verifyBearerAdminToken(token) {
  const payload = verifySessionToken(token);
  if (!payload) return null;
  if (payload.mode === "env") {
    if (!isEnvAdminConfigured()) return null;
    const envEmail = process.env.ADMIN_EMAIL.trim().toLowerCase();
    if (!timingSafeTextEqual(payload.email, envEmail)) return null;
    return { id: 0, email: envEmail, mode: "env" };
  }
  if (!hasSupabaseServiceRole()) return null;
  const client = getSupabaseAdmin();
  const { data, error } = await client.from("admins").select("id, email, token_version, is_active").eq("id", payload.sub).maybeSingle();
  if (error || !data || !data.is_active) return null;
  if (Number(data.token_version) !== payload.v) return null;
  return { id: Number(data.id), email: String(data.email), mode: "db" };
}
async function startPasswordReset2(email, recoveryKey) {
  const normalizedEmail = email.trim().toLowerCase();
  const cleanKey = recoveryKey.trim();
  const client = getSupabaseAdmin();
  const { data: admin, error } = await client.from("admins").select("*").ilike("email", normalizedEmail).eq("is_active", true).maybeSingle();
  if (error) throwSupabaseError("startPasswordReset", error);
  if (!admin) return null;
  const typed = admin;
  const envResetKey = process.env.ADMIN_RESET_KEY?.trim();
  const envResetMatches = envResetKey ? timingSafeTextEqual(cleanKey, envResetKey) : false;
  const dbResetMatches = verifySecret(cleanKey.toUpperCase(), typed.recovery_key_hash) || verifySecret(cleanKey, typed.recovery_key_hash);
  if (!envResetMatches && !dbResetMatches) return null;
  const rawResetToken = crypto3.randomBytes(24).toString("hex");
  const tokenHash = crypto3.createHash("sha256").update(rawResetToken).digest("hex");
  const now = /* @__PURE__ */ new Date();
  const expires = new Date(now.getTime() + 15 * 60 * 1e3);
  const { error: insErr } = await client.from("password_resets").insert({
    admin_id: typed.id,
    token_hash: tokenHash,
    expires_at: expires.toISOString(),
    used: false,
    created_at: now.toISOString()
  });
  if (insErr) throwSupabaseError("startPasswordReset.insert", insErr);
  return rawResetToken;
}
async function completePasswordReset2(email, resetToken, newPassword) {
  const normalizedEmail = email.trim().toLowerCase();
  const client = getSupabaseAdmin();
  const { data: admin } = await client.from("admins").select("*").ilike("email", normalizedEmail).eq("is_active", true).maybeSingle();
  if (!admin) return false;
  const typed = admin;
  const tokenHash = crypto3.createHash("sha256").update(resetToken.trim()).digest("hex");
  const { data: resetRow } = await client.from("password_resets").select("id, expires_at").eq("admin_id", typed.id).eq("token_hash", tokenHash).eq("used", false).order("id", { ascending: false }).limit(1).maybeSingle();
  if (!resetRow) return false;
  if (new Date(String(resetRow.expires_at)).getTime() < Date.now()) return false;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const { error: updErr } = await client.from("admins").update({
    password_hash: hashSecret(newPassword),
    token_version: Number(typed.token_version) + 1,
    updated_at: now
  }).eq("id", typed.id);
  if (updErr) throwSupabaseError("completePasswordReset", updErr);
  await client.from("password_resets").update({ used: true }).eq("id", resetRow.id);
  if (typed.auth_user_id) {
    try {
      await client.auth.admin.updateUserById(typed.auth_user_id, {
        password: newPassword
      });
    } catch {
    }
  }
  return true;
}
async function changeAdminPassword2(adminId, currentPassword, newPassword) {
  const client = getSupabaseAdmin();
  const { data: admin } = await client.from("admins").select("*").eq("id", adminId).maybeSingle();
  if (!admin) return false;
  const typed = admin;
  if (!verifySecret(currentPassword, typed.password_hash)) return false;
  const { error } = await client.from("admins").update({
    password_hash: hashSecret(newPassword),
    token_version: Number(typed.token_version) + 1,
    updated_at: (/* @__PURE__ */ new Date()).toISOString()
  }).eq("id", typed.id);
  if (error) throwSupabaseError("changeAdminPassword", error);
  if (typed.auth_user_id) {
    try {
      await client.auth.admin.updateUserById(typed.auth_user_id, {
        password: newPassword
      });
    } catch {
    }
  }
  return true;
}
async function rotateRecoveryKey2(adminId) {
  const client = getSupabaseAdmin();
  const { data: admin } = await client.from("admins").select("id").eq("id", adminId).maybeSingle();
  if (!admin) return null;
  const nextKey = generateRecoveryKey();
  const { error } = await client.from("admins").update({
    recovery_key_hash: hashSecret(nextKey),
    updated_at: (/* @__PURE__ */ new Date()).toISOString()
  }).eq("id", adminId);
  if (error) throwSupabaseError("rotateRecoveryKey", error);
  return nextKey;
}
function formatVisitorCode2(visitorId) {
  const hash = crypto3.createHash("sha256").update(visitorId).digest("hex").slice(0, 6).toUpperCase();
  return `GB-${hash}`;
}
var ANALYTICS_RESET_KEY2 = "analytics_reset_at";
var DEFAULT_ANALYTICS_RESET_AT2 = "2026-12-31T16:22:27.000Z";
function resolveEffectiveResetAt2(raw) {
  if (raw && typeof raw === "string") {
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) {
      return new Date(parsed).toISOString();
    }
  }
  return DEFAULT_ANALYTICS_RESET_AT2;
}
function maxIso2(a, b) {
  return a >= b ? a : b;
}
async function getAnalyticsResetAt2(client) {
  try {
    const { data, error } = await client.from("store_settings").select("value").eq("key", ANALYTICS_RESET_KEY2).maybeSingle();
    if (error || !data?.value) return DEFAULT_ANALYTICS_RESET_AT2;
    return resolveEffectiveResetAt2(String(data.value));
  } catch {
    return DEFAULT_ANALYTICS_RESET_AT2;
  }
}
async function resetViewCounter2() {
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  if (!hasSupabaseServiceRole()) return nowIso;
  const client = getSupabaseAdmin();
  const { error } = await client.from("store_settings").upsert(
    { key: ANALYTICS_RESET_KEY2, value: nowIso, updated_at: nowIso },
    { onConflict: "key" }
  );
  if (error) throwSupabaseError("resetViewCounter", error);
  return nowIso;
}
function getAnalyticsBoundaries2(resetAt) {
  const now = /* @__PURE__ */ new Date();
  const rawOnlineCutoff = new Date(now.getTime() - 60 * 1e3).toISOString();
  const bstOffsetMs = 6 * 60 * 60 * 1e3;
  const bstNow = new Date(now.getTime() + bstOffsetMs);
  const bstMidnight = Date.UTC(
    bstNow.getUTCFullYear(),
    bstNow.getUTCMonth(),
    bstNow.getUTCDate()
  );
  const rawTodayStart = new Date(bstMidnight - bstOffsetMs).toISOString();
  const rawWeekStart = new Date(bstMidnight - 6 * 24 * 60 * 60 * 1e3 - bstOffsetMs).toISOString();
  const rawMonthStart = new Date(bstMidnight - 29 * 24 * 60 * 60 * 1e3 - bstOffsetMs).toISOString();
  const effectiveReset = resolveEffectiveResetAt2(resetAt);
  return {
    onlineCutoff: maxIso2(rawOnlineCutoff, effectiveReset),
    todayStart: maxIso2(rawTodayStart, effectiveReset),
    weekStart: maxIso2(rawWeekStart, effectiveReset),
    monthStart: maxIso2(rawMonthStart, effectiveReset)
  };
}
async function recordVisitorHeartbeat2(params) {
  if (!hasSupabaseServiceRole()) return;
  const client = getSupabaseAdmin();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const { data: existing } = await client.from("visitor_sessions").select("session_id").eq("session_id", params.sessionId).maybeSingle();
  if (existing) {
    await client.from("visitor_sessions").update({
      last_seen_at: now,
      is_online: params.isOnline,
      current_view: params.currentView,
      current_game: params.currentGame,
      device_type: params.deviceType
    }).eq("session_id", params.sessionId);
  } else {
    await client.from("visitor_sessions").insert({
      session_id: params.sessionId,
      visitor_id: params.visitorId,
      first_seen_at: now,
      last_seen_at: now,
      is_online: params.isOnline,
      current_view: params.currentView,
      current_game: params.currentGame,
      device_type: params.deviceType
    });
  }
}
async function recordPageView2(params) {
  if (!hasSupabaseServiceRole()) return;
  await recordVisitorHeartbeat2({
    visitorId: params.visitorId,
    sessionId: params.sessionId,
    currentView: params.viewName,
    currentGame: params.viewName === "gaming" ? params.pathDetail : "",
    deviceType: params.deviceType,
    isOnline: true
  });
  const client = getSupabaseAdmin();
  await client.from("page_views").insert({
    visitor_id: params.visitorId,
    session_id: params.sessionId,
    view_name: params.viewName,
    path_detail: params.pathDetail,
    created_at: (/* @__PURE__ */ new Date()).toISOString()
  });
}
async function recordGamePlay2(params) {
  if (!hasSupabaseServiceRole()) return;
  await recordVisitorHeartbeat2({
    visitorId: params.visitorId,
    sessionId: params.sessionId,
    currentView: "gaming",
    currentGame: params.gameName,
    deviceType: params.deviceType,
    isOnline: true
  });
  const client = getSupabaseAdmin();
  await client.from("game_plays").insert({
    visitor_id: params.visitorId,
    session_id: params.sessionId,
    game_id: params.gameId,
    game_name: params.gameName,
    score: Math.max(0, Math.floor(params.score)),
    duration_seconds: Math.max(0, Math.floor(params.durationSeconds)),
    completed: params.completed,
    played_at: (/* @__PURE__ */ new Date()).toISOString()
  });
}
async function getPublicAnalyticsSummary2() {
  if (!hasSupabaseServiceRole()) {
    return {
      online_visitors: 1,
      total_unique_visitors: 1,
      today_visitors: 1,
      weekly_visitors: 1,
      monthly_visitors: 1,
      total_page_views: 0,
      today_page_views: 0,
      total_game_plays: 0
    };
  }
  const client = getSupabaseAdmin();
  const resetAt = await getAnalyticsResetAt2(client);
  const { onlineCutoff, todayStart, weekStart, monthStart } = getAnalyticsBoundaries2(resetAt);
  const [sessionsRes, totalViewsRes, todayViewsRes, totalGamesRes] = await Promise.all([
    client.from("visitor_sessions").select("visitor_id, last_seen_at, is_online").gte("last_seen_at", resetAt),
    client.from("page_views").select("id", { count: "exact", head: true }).gte("created_at", resetAt),
    client.from("page_views").select("id", { count: "exact", head: true }).gte("created_at", todayStart),
    client.from("game_plays").select("id", { count: "exact", head: true })
  ]);
  const sessions = sessionsRes.data || [];
  const onlineSet = /* @__PURE__ */ new Set();
  const allUniqueSet = /* @__PURE__ */ new Set();
  const todaySet = /* @__PURE__ */ new Set();
  const weekSet = /* @__PURE__ */ new Set();
  const monthSet = /* @__PURE__ */ new Set();
  for (const s of sessions) {
    const vid = String(s.visitor_id);
    const seen = String(s.last_seen_at);
    allUniqueSet.add(vid);
    if (s.is_online && seen >= onlineCutoff) onlineSet.add(vid);
    if (seen >= todayStart) todaySet.add(vid);
    if (seen >= weekStart) weekSet.add(vid);
    if (seen >= monthStart) monthSet.add(vid);
  }
  return {
    online_visitors: onlineSet.size,
    total_unique_visitors: allUniqueSet.size,
    today_visitors: todaySet.size,
    weekly_visitors: weekSet.size,
    monthly_visitors: monthSet.size,
    total_page_views: Number(totalViewsRes.count || 0),
    today_page_views: Number(todayViewsRes.count || 0),
    total_game_plays: Number(totalGamesRes.count || 0)
  };
}
async function getAdminAnalytics2() {
  const client = getSupabaseAdmin();
  const resetAt = await getAnalyticsResetAt2(client);
  const summary = await getPublicAnalyticsSummary2();
  const { onlineCutoff } = getAnalyticsBoundaries2(resetAt);
  const [sessionsRes, pageViewsRes, gamePlaysRes] = await Promise.all([
    client.from("visitor_sessions").select("*").gte("last_seen_at", resetAt).order("last_seen_at", { ascending: false }),
    client.from("page_views").select("visitor_id, view_name, created_at").gte("created_at", resetAt),
    client.from("game_plays").select("*").order("id", { ascending: false })
  ]);
  const allSessions = sessionsRes.data || [];
  const allPageViews = pageViewsRes.data || [];
  const allGamePlays = gamePlaysRes.data || [];
  const active_sessions = allSessions.filter((r) => Boolean(r.is_online) && String(r.last_seen_at) >= onlineCutoff).slice(0, 50).map((r) => ({
    session_id: String(r.session_id),
    visitor_code: formatVisitorCode2(String(r.visitor_id)),
    current_view: String(r.current_view || "home"),
    current_game: String(r.current_game || ""),
    device_type: String(r.device_type || "desktop"),
    first_seen_at: String(r.first_seen_at),
    last_seen_at: String(r.last_seen_at)
  }));
  const activeByGameName = /* @__PURE__ */ new Map();
  for (const r of allSessions) {
    if (Boolean(r.is_online) && String(r.last_seen_at) >= onlineCutoff && r.current_game) {
      const gName = String(r.current_game);
      if (!activeByGameName.has(gName)) activeByGameName.set(gName, /* @__PURE__ */ new Set());
      activeByGameName.get(gName).add(String(r.visitor_id));
    }
  }
  const gameAgg = /* @__PURE__ */ new Map();
  for (const gp of allGamePlays) {
    const gid = String(gp.game_id);
    if (!gameAgg.has(gid)) {
      gameAgg.set(gid, {
        plays: 0,
        players: /* @__PURE__ */ new Set(),
        highScore: 0,
        totalDur: 0,
        lastPlayed: null
      });
    }
    const entry = gameAgg.get(gid);
    entry.plays += 1;
    entry.players.add(String(gp.visitor_id));
    entry.highScore = Math.max(entry.highScore, Number(gp.score || 0));
    entry.totalDur += Number(gp.duration_seconds || 0);
    const playedAt = String(gp.played_at);
    if (!entry.lastPlayed || playedAt > entry.lastPlayed) {
      entry.lastPlayed = playedAt;
    }
  }
  const game_stats = GAMING_ZONE_GAMES.map((g) => {
    const agg = gameAgg.get(g.id);
    return {
      game_id: g.id,
      game_name: g.name,
      total_plays: agg?.plays || 0,
      unique_players: agg ? agg.players.size : 0,
      high_score: agg?.highScore || 0,
      avg_duration_seconds: agg && agg.plays > 0 ? Math.round(agg.totalDur / agg.plays) : 0,
      active_players: activeByGameName.get(g.name)?.size || activeByGameName.get(g.id)?.size || 0,
      last_played_at: agg?.lastPlayed || null
    };
  });
  const pageMap = /* @__PURE__ */ new Map();
  for (const pv of allPageViews) {
    const vn = String(pv.view_name);
    if (!pageMap.has(vn)) pageMap.set(vn, { views: 0, visitors: /* @__PURE__ */ new Set() });
    const entry = pageMap.get(vn);
    entry.views += 1;
    entry.visitors.add(String(pv.visitor_id));
  }
  const page_breakdown = Array.from(pageMap.entries()).map(([view_name, info]) => ({
    view_name,
    views: info.views,
    unique_visitors: info.visitors.size
  })).sort((a, b) => b.views - a.views);
  const daily_traffic = [];
  const bstOffsetMs = 6 * 60 * 60 * 1e3;
  const nowBst = new Date(Date.now() + bstOffsetMs);
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dayUtc = Date.UTC(
      nowBst.getUTCFullYear(),
      nowBst.getUTCMonth(),
      nowBst.getUTCDate() - offset
    );
    const dayStart = new Date(dayUtc - bstOffsetMs).toISOString();
    const dayEnd = new Date(dayUtc + 24 * 60 * 60 * 1e3 - bstOffsetMs).toISOString();
    const labelDate = new Date(dayUtc).toISOString().slice(0, 10);
    const effectiveDayStart = maxIso2(dayStart, resetAt);
    const dayVisitors = new Set(
      allSessions.filter((s) => String(s.last_seen_at) >= effectiveDayStart && String(s.last_seen_at) < dayEnd).map((s) => String(s.visitor_id))
    );
    const dayViews = allPageViews.filter(
      (pv) => String(pv.created_at) >= effectiveDayStart && String(pv.created_at) < dayEnd
    ).length;
    const dayPlays = allGamePlays.filter(
      (gp) => String(gp.played_at) >= dayStart && String(gp.played_at) < dayEnd
    ).length;
    daily_traffic.push({
      date: labelDate,
      visitors: dayVisitors.size,
      page_views: dayViews,
      game_plays: dayPlays
    });
  }
  const recent_game_plays = allGamePlays.slice(0, 15).map((r) => ({
    id: Number(r.id),
    visitor_code: formatVisitorCode2(String(r.visitor_id)),
    game_id: String(r.game_id),
    game_name: String(r.game_name),
    score: Number(r.score || 0),
    duration_seconds: Number(r.duration_seconds || 0),
    played_at: String(r.played_at)
  }));
  return {
    summary,
    active_sessions,
    game_stats,
    page_breakdown,
    daily_traffic,
    recent_game_plays,
    reset_at: resetAt
  };
}

// server/dataStore.ts
async function canUseSupabase(forceCheck = false) {
  if (!isSupabaseConfigured()) return false;
  return isSupabaseSchemaReady(forceCheck);
}
async function getPersistenceInfo(forceCheck = false) {
  const supabaseConfigured = isSupabaseConfigured();
  const supabaseServiceRoleConfigured = hasSupabaseServiceRole();
  const schemaReady = supabaseConfigured ? await isSupabaseSchemaReady(forceCheck) : false;
  const schemaPending = supabaseConfigured && !schemaReady;
  const schemaDiagnostic = schemaPending ? getLastSchemaDiagnostic() : "";
  if (supabaseConfigured && schemaReady) {
    const missingServiceRole = !supabaseServiceRoleConfigured;
    return {
      ephemeral: missingServiceRole,
      persistenceMode: missingServiceRole ? "ephemeral" : "persistent",
      storageProvider: "supabase",
      supabaseConfigured: true,
      supabaseServiceRoleConfigured,
      schemaPending: false,
      schemaDiagnostic: ""
    };
  }
  if (schemaPending) {
    return {
      ephemeral: true,
      persistenceMode: "ephemeral",
      storageProvider: "supabase-pending",
      supabaseConfigured: true,
      supabaseServiceRoleConfigured,
      schemaPending: true,
      schemaDiagnostic
    };
  }
  const ephemeral = isEphemeralVercelMode();
  const storageProvider = !ephemeral && process.env.VERCEL ? "kv" : "sqlite";
  return {
    ephemeral,
    persistenceMode: ephemeral ? "ephemeral" : "persistent",
    storageProvider,
    supabaseConfigured: false,
    supabaseServiceRoleConfigured: false,
    schemaPending: false,
    schemaDiagnostic: ""
  };
}
async function syncBeforeRead() {
  if (await canUseSupabase()) return;
  await syncDbBeforeRead();
}
async function persistAfterWrite() {
  if (await canUseSupabase()) return;
  await persistDbAfterWrite();
}
async function getPublicSettings3() {
  if (await canUseSupabase()) return getPublicSettings2();
  return getPublicSettings();
}
async function getAdminSettings3() {
  if (await canUseSupabase()) return getAdminSettings2();
  return getAdminSettings();
}
async function getWhatsAppNumber3() {
  if (await canUseSupabase()) return getWhatsAppNumber2();
  return getWhatsAppNumber();
}
async function updateSettings3(updates) {
  if (await canUseSupabase()) return updateSettings2(updates);
  const next = updateSettings(updates);
  await persistDbAfterWrite();
  return next;
}
async function listCategories3(onlyActive = false) {
  if (await canUseSupabase()) return listCategories2(onlyActive);
  return listCategories(onlyActive);
}
async function createCategory2(name, description, isActive) {
  if (await canUseSupabase()) return createCategory(name, description, isActive);
  const database = getDb();
  let slug = slugify(name);
  if (database.prepare("SELECT id FROM categories WHERE slug = ?").get(slug)) {
    slug = `${slug}-${Date.now().toString(36)}`;
  }
  const maxOrder = database.prepare("SELECT COALESCE(MAX(sort_order), 0) AS m FROM categories").get().m;
  database.prepare(
    "INSERT INTO categories (name, slug, description, sort_order, is_active) VALUES (?, ?, ?, ?, ?)"
  ).run(name, slug, description, maxOrder + 1, isActive ? 1 : 0);
  await persistDbAfterWrite();
  return listCategories(false);
}
async function updateCategory2(id, name, description, isActive) {
  if (await canUseSupabase()) return updateCategory(id, name, description, isActive);
  getDb().prepare(
    "UPDATE categories SET name = ?, description = ?, is_active = ? WHERE id = ?"
  ).run(name, description, isActive ? 1 : 0, id);
  await persistDbAfterWrite();
  return listCategories(false);
}
async function deleteCategory2(id) {
  if (await canUseSupabase()) return deleteCategory(id);
  getDb().prepare("DELETE FROM categories WHERE id = ?").run(id);
  await persistDbAfterWrite();
  return listCategories(false);
}
async function listHeroSlides3(onlyActive = false) {
  if (await canUseSupabase()) return listHeroSlides2(onlyActive);
  return listHeroSlides(onlyActive);
}
async function createHeroSlide2(input) {
  if (await canUseSupabase()) return createHeroSlide(input);
  const database = getDb();
  const maxOrder = database.prepare("SELECT COALESCE(MAX(sort_order), 0) AS m FROM hero_slides").get().m;
  database.prepare(
    `INSERT INTO hero_slides (title, description, image_url, button_text, button_link, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    input.title,
    input.description,
    input.image_url,
    input.button_text,
    input.button_link,
    maxOrder + 1,
    input.is_active ? 1 : 0
  );
  await persistDbAfterWrite();
  return listHeroSlides(false);
}
async function updateHeroSlide2(id, input) {
  if (await canUseSupabase()) return updateHeroSlide(id, input);
  getDb().prepare(
    `UPDATE hero_slides
       SET title = ?, description = ?, image_url = ?, button_text = ?, button_link = ?, is_active = ?
       WHERE id = ?`
  ).run(
    input.title,
    input.description,
    input.image_url,
    input.button_text,
    input.button_link,
    input.is_active ? 1 : 0,
    id
  );
  await persistDbAfterWrite();
  return listHeroSlides(false);
}
async function deleteHeroSlide2(id) {
  if (await canUseSupabase()) return deleteHeroSlide(id);
  getDb().prepare("DELETE FROM hero_slides WHERE id = ?").run(id);
  await persistDbAfterWrite();
  return listHeroSlides(false);
}
async function reorderHeroSlides2(ids) {
  if (await canUseSupabase()) return reorderHeroSlides(ids);
  const database = getDb();
  const stmt = database.prepare("UPDATE hero_slides SET sort_order = ? WHERE id = ?");
  database.transaction(() => {
    ids.forEach((id, idx) => {
      if (Number.isInteger(id)) stmt.run(idx + 1, id);
    });
  })();
  await persistDbAfterWrite();
  return listHeroSlides(false);
}
async function listPromoSlides3(onlyActive = false) {
  if (await canUseSupabase()) return listPromoSlides2(onlyActive);
  return listPromoSlides(onlyActive);
}
async function createPromoSlide2(input) {
  if (await canUseSupabase()) return createPromoSlide(input);
  const database = getDb();
  const maxOrder = database.prepare("SELECT COALESCE(MAX(sort_order), 0) AS m FROM promo_slides").get().m;
  database.prepare(
    `INSERT INTO promo_slides (title, subtitle, image_url, link_url, link_text, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    input.title,
    input.subtitle,
    input.image_url,
    input.link_url,
    input.link_text,
    maxOrder + 1,
    input.is_active ? 1 : 0
  );
  await persistDbAfterWrite();
  return listPromoSlides(false);
}
async function updatePromoSlide2(id, input) {
  if (await canUseSupabase()) return updatePromoSlide(id, input);
  getDb().prepare(
    `UPDATE promo_slides
       SET title = ?, subtitle = ?, image_url = ?, link_url = ?, link_text = ?, is_active = ?
       WHERE id = ?`
  ).run(
    input.title,
    input.subtitle,
    input.image_url,
    input.link_url,
    input.link_text,
    input.is_active ? 1 : 0,
    id
  );
  await persistDbAfterWrite();
  return listPromoSlides(false);
}
async function deletePromoSlide2(id) {
  if (await canUseSupabase()) return deletePromoSlide(id);
  getDb().prepare("DELETE FROM promo_slides WHERE id = ?").run(id);
  await persistDbAfterWrite();
  return listPromoSlides(false);
}
async function reorderPromoSlides2(ids) {
  if (await canUseSupabase()) return reorderPromoSlides(ids);
  const database = getDb();
  const stmt = database.prepare("UPDATE promo_slides SET sort_order = ? WHERE id = ?");
  database.transaction(() => {
    ids.forEach((id, idx) => {
      if (Number.isInteger(id)) stmt.run(idx + 1, id);
    });
  })();
  await persistDbAfterWrite();
  return listPromoSlides(false);
}
async function listProducts3(onlyActive = false) {
  if (await canUseSupabase()) return listProducts2(onlyActive);
  return listProducts(onlyActive);
}
async function getProductById3(id, onlyActive = false) {
  if (await canUseSupabase()) return getProductById2(id, onlyActive);
  const p = getProductById(id);
  if (!p) return null;
  if (onlyActive && !p.is_active) return null;
  return p;
}
async function createProduct2(input) {
  if (await canUseSupabase()) return createProduct(input);
  const database = getDb();
  let slug = slugify(input.name);
  if (database.prepare("SELECT id FROM products WHERE slug = ?").get(slug)) {
    slug = `${slug}-${Date.now().toString(36)}`;
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  database.prepare(
    `INSERT INTO products (
        name, slug, category_id, price, compare_at_price, description, details,
        images, stock, product_type, external_url, is_featured, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    input.name,
    slug,
    input.category_id,
    input.price,
    input.compare_at_price,
    input.description,
    JSON.stringify(input.details),
    JSON.stringify(input.images),
    input.stock,
    input.product_type,
    input.external_url,
    input.is_featured ? 1 : 0,
    input.is_active ? 1 : 0,
    now,
    now
  );
  await persistDbAfterWrite();
  return {
    products: listProducts(false),
    stats: getAdminStats()
  };
}
async function updateProduct2(id, input) {
  if (await canUseSupabase()) return updateProduct(id, input);
  getDb().prepare(
    `UPDATE products
       SET name = ?, category_id = ?, price = ?, compare_at_price = ?, description = ?,
           details = ?, images = ?, stock = ?, product_type = ?, external_url = ?,
           is_featured = ?, is_active = ?, updated_at = ?
       WHERE id = ?`
  ).run(
    input.name,
    input.category_id,
    input.price,
    input.compare_at_price,
    input.description,
    JSON.stringify(input.details),
    JSON.stringify(input.images),
    input.stock,
    input.product_type,
    input.external_url,
    input.is_featured ? 1 : 0,
    input.is_active ? 1 : 0,
    (/* @__PURE__ */ new Date()).toISOString(),
    id
  );
  await persistDbAfterWrite();
  return {
    products: listProducts(false),
    stats: getAdminStats()
  };
}
async function updateProductStock2(id, stock) {
  if (await canUseSupabase()) return updateProductStock(id, stock);
  getDb().prepare("UPDATE products SET stock = ?, updated_at = ? WHERE id = ?").run(stock, (/* @__PURE__ */ new Date()).toISOString(), id);
  await persistDbAfterWrite();
  return {
    products: listProducts(false),
    stats: getAdminStats()
  };
}
async function deleteProduct2(id) {
  if (await canUseSupabase()) return deleteProduct(id);
  getDb().prepare("DELETE FROM products WHERE id = ?").run(id);
  await persistDbAfterWrite();
  return {
    products: listProducts(false),
    stats: getAdminStats()
  };
}
async function createOrder2(input) {
  if (isSupabaseConfigured()) {
    const ready = await isSupabaseSchemaReady(true);
    if (!ready) {
      throw new Error(
        "Supabase database tables are not created yet. Open Supabase Dashboard \u2192 SQL Editor and run supabase/schema.sql before placing orders."
      );
    }
    return createOrder(input);
  }
  const database = getDb();
  const createdOrderId = database.transaction(() => {
    let subtotal = 0;
    const lineItems = [];
    for (const reqItem of input.items) {
      const product = getProductById(reqItem.product_id);
      if (!product || !product.is_active) {
        throw new Error("One of the selected products is no longer available.");
      }
      if (product.stock < reqItem.quantity) {
        throw new Error(
          `Only ${product.stock} unit(s) left in stock for "${product.name}".`
        );
      }
      const lineTotal = Number((product.price * reqItem.quantity).toFixed(2));
      subtotal += lineTotal;
      lineItems.push({
        product_id: product.id,
        product_name: product.name,
        product_image: product.images[0] || "",
        unit_price: product.price,
        quantity: reqItem.quantity,
        line_total: lineTotal
      });
      database.prepare("UPDATE products SET stock = stock - ?, updated_at = ? WHERE id = ?").run(reqItem.quantity, (/* @__PURE__ */ new Date()).toISOString(), product.id);
    }
    const qualifiesFreeDelivery = input.freeDeliveryThreshold > 0 && subtotal >= input.freeDeliveryThreshold;
    const deliveryFee = qualifiesFreeDelivery ? 0 : input.deliveryFee;
    const totalAmount = Number((subtotal + deliveryFee).toFixed(2));
    let orderCode = input.orderCodeGenerator();
    while (database.prepare("SELECT id FROM orders WHERE order_code = ?").get(orderCode)) {
      orderCode = input.orderCodeGenerator();
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const insertOrder = database.prepare(
      `INSERT INTO orders (
          order_code, customer_name, customer_phone, customer_phone_normalized,
          delivery_address, order_notes, subtotal, delivery_fee, total_amount,
          status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?)`
    ).run(
      orderCode,
      input.customerName,
      input.customerPhone,
      input.normalizedPhone,
      input.deliveryAddress,
      input.orderNotes,
      subtotal,
      deliveryFee,
      totalAmount,
      now,
      now
    );
    const orderId = Number(insertOrder.lastInsertRowid);
    const insertItem = database.prepare(
      `INSERT INTO order_items (
        order_id, product_id, product_name, product_image, unit_price, quantity, line_total
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const li of lineItems) {
      insertItem.run(
        orderId,
        li.product_id,
        li.product_name,
        li.product_image,
        li.unit_price,
        li.quantity,
        li.line_total
      );
    }
    database.prepare(
      `INSERT INTO order_status_history (order_id, status, note, changed_at)
         VALUES (?, 'Pending', 'Order placed on website checkout', ?)`
    ).run(orderId, now);
    return orderId;
  })();
  await persistDbAfterWrite();
  const created = getOrderRecord(createdOrderId);
  if (!created) {
    throw new Error("Order created but could not be loaded.");
  }
  return created;
}
async function trackOrderVerified3(orderCode, phone) {
  if (await canUseSupabase(true)) return trackOrderVerified2(orderCode, phone);
  return trackOrderVerified(orderCode, phone);
}
async function verifyOrderForGaming3(orderCode) {
  if (await canUseSupabase(true)) return verifyOrderForGaming2(orderCode);
  return verifyOrderForGaming(orderCode);
}
async function listAllOrders3(search = "", statusFilter = "") {
  if (await canUseSupabase()) return listAllOrders2(search, statusFilter);
  return listAllOrders(search, statusFilter);
}
async function updateOrderStatus2(orderId, status, note = "") {
  if (await canUseSupabase()) return updateOrderStatus(orderId, status, note);
  const existing = getOrderRecord(orderId);
  if (!existing) {
    throw new Error("Order not found.");
  }
  const database = getDb();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  database.transaction(() => {
    database.prepare("UPDATE orders SET status = ?, updated_at = ? WHERE id = ?").run(status, now, orderId);
    database.prepare(
      "INSERT INTO order_status_history (order_id, status, note, changed_at) VALUES (?, ?, ?, ?)"
    ).run(orderId, status, note || `Status updated to ${status}`, now);
  })();
  await persistDbAfterWrite();
  const updated = getOrderRecord(orderId);
  if (!updated) {
    throw new Error("Order not found.");
  }
  return {
    order: updated,
    orders: listAllOrders(),
    stats: getAdminStats()
  };
}
async function listCustomers3() {
  if (await canUseSupabase()) return listCustomers2();
  return listCustomers();
}
async function getAdminStats3() {
  if (await canUseSupabase()) return getAdminStats2();
  return getAdminStats();
}
async function saveMediaAsset3(id, mimeType, buffer) {
  if (await canUseSupabase()) {
    await saveMediaAsset2(id, mimeType, buffer);
    return;
  }
  await saveMediaAsset(id, mimeType, buffer);
}
async function getMediaAsset3(id) {
  if (await canUseSupabase()) return getMediaAsset2(id);
  return getMediaAsset(id);
}
async function needsAdminBootstrap3() {
  if (await canUseSupabase(true)) return needsAdminBootstrap2();
  return needsAdminBootstrap();
}
async function bootstrapFirstAdmin3(email, password) {
  if (await canUseSupabase(true)) return bootstrapFirstAdmin2(email, password);
  const res = bootstrapFirstAdmin(email, password);
  await persistDbAfterWrite();
  return res;
}
async function authenticateAdmin3(email, password) {
  if (await canUseSupabase(true)) return authenticateAdmin2(email, password);
  return authenticateAdmin(email, password);
}
async function startPasswordReset3(email, recoveryKey) {
  if (await canUseSupabase(true)) return startPasswordReset2(email, recoveryKey);
  const token = startPasswordReset(email, recoveryKey);
  if (token) await persistDbAfterWrite();
  return token;
}
async function completePasswordReset3(email, resetToken, newPassword) {
  if (await canUseSupabase(true)) {
    return completePasswordReset2(email, resetToken, newPassword);
  }
  const ok = completePasswordReset(email, resetToken, newPassword);
  if (ok) await persistDbAfterWrite();
  return ok;
}
async function changeAdminPassword3(adminId, currentPassword, newPassword) {
  if (await canUseSupabase()) {
    return changeAdminPassword2(adminId, currentPassword, newPassword);
  }
  const ok = changeAdminPassword(adminId, currentPassword, newPassword);
  if (ok) await persistDbAfterWrite();
  return ok;
}
async function rotateRecoveryKey3(adminId) {
  if (await canUseSupabase()) return rotateRecoveryKey2(adminId);
  const next = rotateRecoveryKey(adminId);
  if (next) await persistDbAfterWrite();
  return next;
}
async function requireAdmin2(req, res, next) {
  if (!await canUseSupabase()) {
    requireAdmin(req, res, next);
    return;
  }
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    const token = authHeader.slice(7).trim();
    const admin = await verifyBearerAdminToken(token);
    if (!admin) {
      res.status(401).json({ error: "Invalid or expired session" });
      return;
    }
    req.admin = admin;
    next();
  } catch (err) {
    next(err);
  }
}
async function recordVisitorHeartbeat3(params) {
  if (await canUseSupabase()) {
    await recordVisitorHeartbeat2(params);
    return;
  }
  recordVisitorHeartbeat(params);
}
async function recordPageView3(params) {
  if (await canUseSupabase()) {
    await recordPageView2(params);
    return;
  }
  recordPageView(params);
  await persistDbAfterWrite();
}
async function recordGamePlay3(params) {
  if (await canUseSupabase()) {
    await recordGamePlay2(params);
    return;
  }
  recordGamePlay(params);
  await persistDbAfterWrite();
}
async function getPublicAnalyticsSummary3() {
  if (await canUseSupabase()) return getPublicAnalyticsSummary2();
  return getPublicAnalyticsSummary();
}
async function getAdminAnalytics3() {
  if (await canUseSupabase()) return getAdminAnalytics2();
  return getAdminAnalytics();
}
async function resetViewCounter3() {
  if (await canUseSupabase()) return resetViewCounter2();
  const resetAt = resetViewCounter();
  await persistDbAfterWrite();
  return resetAt;
}

// server/communityStore.ts
var RETENTION_DAYS = 3;
var DAY_MS = 24 * 60 * 60 * 1e3;
var DEFAULT_NEWS_EXPIRY_HOURS = 24;
var EXT_KEYS = {
  flags: "_gb_ext_feature_flags_v1",
  quiz: "_gb_ext_daily_quiz_v1",
  puzzle: "_gb_ext_daily_puzzle_v1",
  news: "_gb_ext_daily_news_v1"
};
var DEFAULT_FEATURE_FLAGS = {
  prayer_times_enabled: true,
  daily_quiz_enabled: true,
  weather_update_enabled: true,
  puzzle_zone_enabled: true,
  daily_news_enabled: true
};
var DEFAULT_BD_NEWS_CHANNEL_SEEDS = [
  { id: "src-bd-01", name: "\u09AA\u09CD\u09B0\u09A5\u09AE \u0986\u09B2\u09CB (prothomalo.com)", url: "https://www.prothomalo.com/feed" },
  { id: "src-bd-02", name: "\u09AC\u09BE\u0982\u09B2\u09BE\u09A6\u09C7\u09B6 \u09AA\u09CD\u09B0\u09A4\u09BF\u09A6\u09BF\u09A8 (bd-pratidin.com)", url: "https://www.bd-pratidin.com" },
  { id: "src-bd-03", name: "\u09AF\u09C1\u0997\u09BE\u09A8\u09CD\u09A4\u09B0 (jugantor.com)", url: "https://www.jugantor.com" },
  { id: "src-bd-04", name: "\u0995\u09BE\u09B2\u09C7\u09B0 \u0995\u09A3\u09CD\u09A0 (kalerkantho.com)", url: "https://www.kalerkantho.com" },
  { id: "src-bd-05", name: "\u09B8\u09AE\u0995\u09BE\u09B2 (samakal.com)", url: "https://samakal.com" },
  { id: "src-bd-06", name: "\u0987\u09A4\u09CD\u09A4\u09C7\u09AB\u09BE\u0995 (ittefaq.com.bd)", url: "https://www.ittefaq.com.bd" },
  { id: "src-bd-07", name: "\u099C\u09A8\u0995\u09A3\u09CD\u09A0 (dailyjanakantha.com)", url: "https://www.dailyjanakantha.com/rss/rss.xml" },
  { id: "src-bd-08", name: "\u09A6\u09C8\u09A8\u09BF\u0995 \u0987\u09A8\u0995\u09BF\u09B2\u09BE\u09AC (dailyinqilab.com)", url: "https://www.dailyinqilab.com" },
  { id: "src-bd-09", name: "\u09AF\u09BE\u09AF\u09BC\u09AF\u09BE\u09AF\u09BC\u09A6\u09BF\u09A8 (jaijaidinbd.com)", url: "https://www.jaijaidinbd.com" },
  { id: "src-bd-10", name: "\u09A8\u09AF\u09BC\u09BE \u09A6\u09BF\u0997\u09A8\u09CD\u09A4 (dailynayadiganta.com)", url: "https://www.dailynayadiganta.com" },
  { id: "src-bd-11", name: "\u09A2\u09BE\u0995\u09BE \u09AA\u09CB\u09B8\u09CD\u099F (dhakapost.com)", url: "https://www.dhakapost.com/rss/rss.xml" },
  { id: "src-bd-12", name: "\u09AC\u09BE\u0982\u09B2\u09BE \u099F\u09CD\u09B0\u09BF\u09AC\u09BF\u0989\u09A8 (banglatribune.com)", url: "https://www.banglatribune.com" },
  { id: "src-bd-13", name: "\u099C\u09BE\u0997\u09CB \u09A8\u09BF\u0989\u099C \u09E8\u09EA (jagonews24.com)", url: "https://www.jagonews24.com/rss/rss.xml" },
  { id: "src-bd-14", name: "\u09AC\u09BE\u09B0\u09CD\u09A4\u09BE\u09E8\u09EA (barta24.com)", url: "https://barta24.com" },
  { id: "src-bd-15", name: "\u09B0\u09BE\u0987\u099C\u09BF\u0982\u09AC\u09BF\u09A1\u09BF (risingbd.com)", url: "https://www.risingbd.com" },
  { id: "src-bd-16", name: "\u09A2\u09BE\u0995\u09BE \u099F\u09BE\u0987\u09AE\u09B8 (dhakatimes24.com)", url: "https://www.dhakatimes24.com" },
  { id: "src-bd-17", name: "\u09A6\u09CD\u09AF \u09A1\u09C7\u0987\u09B2\u09BF \u09B8\u09CD\u099F\u09BE\u09B0 (thedailystar.net)", url: "https://www.thedailystar.net/rss.xml" },
  { id: "src-bd-18", name: "\u09AC\u09BF\u09A1\u09BF\u09A8\u09BF\u0989\u099C \u099F\u09CB\u09AF\u09BC\u09C7\u09A8\u09CD\u099F\u09BF\u09AB\u09CB\u09B0 (bdnews24.com)", url: "https://bdnews24.com" },
  { id: "src-bd-19", name: "\u09A8\u09BF\u0989\u099C\u09E8\u09EA (news24bd.tv)", url: "https://www.news24bd.tv/rss.xml" },
  { id: "src-bd-20", name: "\u09B8\u09AE\u09AF\u09BC \u09A8\u09BF\u0989\u099C (somoynews.tv)", url: "https://www.somoynews.tv" }
];
var DEFAULT_NEWS_STATE = {
  config: {
    auto_collect: true,
    auto_publish_verified: true,
    expiry_hours: DEFAULT_NEWS_EXPIRY_HOURS,
    archive_retention_days: 0
  },
  sources: [],
  articles: [],
  expiredKeys: [],
  seeded20BdV1: false,
  migrated24hV1: true,
  lastCollectedAt: null
};
async function readExtJson(key, fallback) {
  try {
    if (await canUseSupabase()) {
      const client = getSupabaseReader();
      const { data, error } = await client.from("store_settings").select("value").eq("key", key).maybeSingle();
      if (!error && data?.value) {
        return JSON.parse(String(data.value));
      }
      return fallback;
    }
    await syncDbBeforeRead();
    const row = getDb().prepare("SELECT value FROM settings WHERE key = ?").get(key);
    if (row?.value) {
      return JSON.parse(row.value);
    }
    return fallback;
  } catch {
    return fallback;
  }
}
async function writeExtJson(key, value) {
  if (key === EXT_KEYS.news || key === EXT_KEYS.flags) {
    newsPublicCache = null;
  }
  const serialized = JSON.stringify(value);
  if (await canUseSupabase()) {
    const client = getSupabaseAdmin();
    const { error } = await client.from("store_settings").upsert(
      { key, value: serialized, updated_at: (/* @__PURE__ */ new Date()).toISOString() },
      { onConflict: "key" }
    );
    if (error) throw new Error(error.message);
    return;
  }
  getDb().prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(key, serialized);
  await persistDbAfterWrite();
}
function getBdDateKey(offsetDays = 0) {
  const bdMs = Date.now() + 6 * 60 * 60 * 1e3 + offsetDays * DAY_MS;
  return new Date(bdMs).toISOString().slice(0, 10);
}
function daysBetweenDateKeys(olderKey, newerKey) {
  const t1 = Date.parse(`${olderKey}T00:00:00Z`);
  const t2 = Date.parse(`${newerKey}T00:00:00Z`);
  if (Number.isNaN(t1) || Number.isNaN(t2)) return 999;
  return Math.floor((t2 - t1) / DAY_MS);
}
function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function makeRng(seedStr) {
  let s = hashSeed(seedStr) || 1;
  return () => {
    s = s + 1831565813 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
async function getFeatureFlags() {
  const stored = await readExtJson(
    EXT_KEYS.flags,
    DEFAULT_FEATURE_FLAGS
  );
  return {
    prayer_times_enabled: stored.prayer_times_enabled !== false,
    daily_quiz_enabled: stored.daily_quiz_enabled !== false,
    weather_update_enabled: stored.weather_update_enabled !== false,
    puzzle_zone_enabled: stored.puzzle_zone_enabled !== false,
    daily_news_enabled: stored.daily_news_enabled !== false
  };
}
async function updateFeatureFlags(updates) {
  const current = await getFeatureFlags();
  const next = {
    prayer_times_enabled: updates.prayer_times_enabled !== void 0 ? Boolean(updates.prayer_times_enabled) : current.prayer_times_enabled,
    daily_quiz_enabled: updates.daily_quiz_enabled !== void 0 ? Boolean(updates.daily_quiz_enabled) : current.daily_quiz_enabled,
    weather_update_enabled: updates.weather_update_enabled !== void 0 ? Boolean(updates.weather_update_enabled) : current.weather_update_enabled,
    puzzle_zone_enabled: updates.puzzle_zone_enabled !== void 0 ? Boolean(updates.puzzle_zone_enabled) : current.puzzle_zone_enabled,
    daily_news_enabled: updates.daily_news_enabled !== void 0 ? Boolean(updates.daily_news_enabled) : current.daily_news_enabled
  };
  await writeExtJson(EXT_KEYS.flags, next);
  return next;
}
var CURATED_QUIZ_BANK = [
  {
    category: "Islamic",
    question: "\u09AA\u09AC\u09BF\u09A4\u09CD\u09B0 \u0995\u09C1\u09B0\u0986\u09A8 \u09B6\u09B0\u09C0\u09AB\u09C7 \u09AE\u09CB\u099F \u0995\u09A4\u099F\u09BF \u09B8\u09C2\u09B0\u09BE \u09B0\u09DF\u09C7\u099B\u09C7?",
    options: ["\u09E7\u09E7\u09E6\u099F\u09BF", "\u09E7\u09E7\u09EA\u099F\u09BF", "\u09E7\u09E8\u09E6\u099F\u09BF", "\u09E7\u09E6\u09EA\u099F\u09BF"],
    correctIndex: 1,
    explanation: "\u09AA\u09AC\u09BF\u09A4\u09CD\u09B0 \u0995\u09C1\u09B0\u0986\u09A8 \u09AE\u09BE\u099C\u09BF\u09A6\u09C7 \u09AE\u09CB\u099F \u09E7\u09E7\u09EA\u099F\u09BF \u09B8\u09C2\u09B0\u09BE \u09B0\u09DF\u09C7\u099B\u09C7\u0964"
  },
  {
    category: "Islamic",
    question: "\u0987\u09B8\u09B2\u09BE\u09AE\u09C7\u09B0 \u09AA\u09CD\u09B0\u09A5\u09AE \u0996\u09B2\u09BF\u09AB\u09BE \u0995\u09C7 \u099B\u09BF\u09B2\u09C7\u09A8?",
    options: [
      "\u09B9\u09AF\u09B0\u09A4 \u0989\u09AE\u09B0 (\u09B0\u09BE.)",
      "\u09B9\u09AF\u09B0\u09A4 \u0986\u09AC\u09C1 \u09AC\u0995\u09B0 \u09B8\u09BF\u09A6\u09CD\u09A6\u09BF\u0995 (\u09B0\u09BE.)",
      "\u09B9\u09AF\u09B0\u09A4 \u0989\u09B8\u09AE\u09BE\u09A8 (\u09B0\u09BE.)",
      "\u09B9\u09AF\u09B0\u09A4 \u0986\u09B2\u09C0 (\u09B0\u09BE.)"
    ],
    correctIndex: 1,
    explanation: "\u09B9\u09AF\u09B0\u09A4 \u0986\u09AC\u09C1 \u09AC\u0995\u09B0 \u09B8\u09BF\u09A6\u09CD\u09A6\u09BF\u0995 (\u09B0\u09BE.) \u099B\u09BF\u09B2\u09C7\u09A8 \u0987\u09B8\u09B2\u09BE\u09AE\u09C7\u09B0 \u09AA\u09CD\u09B0\u09A5\u09AE \u0996\u09B2\u09BF\u09AB\u09BE\u0964"
  },
  {
    category: "Islamic",
    question: '\u0995\u09C1\u09B0\u0986\u09A8\u09C7\u09B0 \u0995\u09CB\u09A8 \u09B8\u09C2\u09B0\u09BE\u0995\u09C7 "\u0995\u09C1\u09B0\u0986\u09A8\u09C7\u09B0 \u09B9\u09C3\u09A6\u09DF" (Heart of the Quran) \u09AC\u09B2\u09BE \u09B9\u09DF?',
    options: ["\u09B8\u09C2\u09B0\u09BE \u09AB\u09BE\u09A4\u09BF\u09B9\u09BE", "\u09B8\u09C2\u09B0\u09BE \u0987\u09DF\u09BE\u09B8\u09BF\u09A8", "\u09B8\u09C2\u09B0\u09BE \u09AE\u09C1\u09B2\u0995", "\u09B8\u09C2\u09B0\u09BE \u0986\u09B0-\u09B0\u09B9\u09AE\u09BE\u09A8"],
    correctIndex: 1,
    explanation: "\u09B9\u09BE\u09A6\u09BF\u09B8 \u0993 \u0987\u09B8\u09B2\u09BE\u09AE\u09C0 \u0990\u09A4\u09BF\u09B9\u09CD\u09AF \u0985\u09A8\u09C1\u09AF\u09BE\u09DF\u09C0 \u09B8\u09C2\u09B0\u09BE \u0987\u09DF\u09BE\u09B8\u09BF\u09A8\u0995\u09C7 \u0995\u09C1\u09B0\u0986\u09A8\u09C7\u09B0 \u09B9\u09C3\u09A6\u09DF \u09AC\u09B2\u09BE \u09B9\u09DF\u0964"
  },
  {
    category: "Islamic",
    question: "\u0987\u09B8\u09B2\u09BE\u09AE\u09C7 \u09A6\u09C8\u09A8\u09BF\u0995 \u09AB\u09B0\u099C \u09A8\u09BE\u09AE\u09BE\u099C \u0995\u09A4 \u0993\u09DF\u09BE\u0995\u09CD\u09A4?",
    options: ["\u09E9 \u0993\u09DF\u09BE\u0995\u09CD\u09A4", "\u09EA \u0993\u09DF\u09BE\u0995\u09CD\u09A4", "\u09EB \u0993\u09DF\u09BE\u0995\u09CD\u09A4", "\u09EC \u0993\u09DF\u09BE\u0995\u09CD\u09A4"],
    correctIndex: 2,
    explanation: "\u09AA\u09CD\u09B0\u09A4\u09BF\u09A6\u09BF\u09A8 \u09AB\u099C\u09B0, \u09AF\u09CB\u09B9\u09B0, \u0986\u09B8\u09B0, \u09AE\u09BE\u0997\u09B0\u09BF\u09AC \u0993 \u0987\u09B6\u09BE \u2014 \u09AE\u09CB\u099F \u09EB \u0993\u09DF\u09BE\u0995\u09CD\u09A4 \u09A8\u09BE\u09AE\u09BE\u099C \u09AB\u09B0\u099C\u0964"
  },
  {
    category: "Islamic",
    question: "\u09B9\u09BF\u099C\u09B0\u09BF \u09B8\u09A8\u09C7\u09B0 \u09AA\u09CD\u09B0\u09A5\u09AE \u09AE\u09BE\u09B8 \u0995\u09CB\u09A8\u099F\u09BF?",
    options: ["\u09B8\u09AB\u09B0", "\u09B0\u09AE\u099C\u09BE\u09A8", "\u09AE\u09C1\u09B9\u09B0\u09B0\u09AE", "\u09B0\u09AC\u09BF\u0989\u09B2 \u0986\u0989\u09DF\u09BE\u09B2"],
    correctIndex: 2,
    explanation: "\u0987\u09B8\u09B2\u09BE\u09AE\u09C0 \u09B9\u09BF\u099C\u09B0\u09BF \u0995\u09CD\u09AF\u09BE\u09B2\u09C7\u09A8\u09CD\u09A1\u09BE\u09B0\u09C7\u09B0 \u09AA\u09CD\u09B0\u09A5\u09AE \u09AE\u09BE\u09B8 \u09B9\u09B2\u09CB \u09AE\u09C1\u09B9\u09B0\u09B0\u09AE\u0964"
  },
  {
    category: "Islamic",
    question: "\u09AA\u09AC\u09BF\u09A4\u09CD\u09B0 \u0995\u09C1\u09B0\u0986\u09A8\u09C7\u09B0 \u09B8\u09AC\u099A\u09C7\u09DF\u09C7 \u09A6\u09C0\u09B0\u09CD\u0998 \u09B8\u09C2\u09B0\u09BE \u0995\u09CB\u09A8\u099F\u09BF?",
    options: ["\u09B8\u09C2\u09B0\u09BE \u0986\u09B2\u09C7 \u0987\u09AE\u09B0\u09BE\u09A8", "\u09B8\u09C2\u09B0\u09BE \u09AC\u09BE\u0995\u09BE\u09B0\u09BE", "\u09B8\u09C2\u09B0\u09BE \u09A8\u09BF\u09B8\u09BE", "\u09B8\u09C2\u09B0\u09BE \u09AE\u09BE\u09DF\u09BF\u09A6\u09BE\u09B9"],
    correctIndex: 1,
    explanation: "\u09E8\u09EE\u09EC \u0986\u09DF\u09BE\u09A4\u09AC\u09BF\u09B6\u09BF\u09B7\u09CD\u099F \u09B8\u09C2\u09B0\u09BE \u0986\u09B2-\u09AC\u09BE\u0995\u09BE\u09B0\u09BE \u0995\u09C1\u09B0\u0986\u09A8\u09C7\u09B0 \u09A6\u09C0\u09B0\u09CD\u0998\u09A4\u09AE \u09B8\u09C2\u09B0\u09BE\u0964"
  },
  {
    category: "Islamic",
    question: "\u09B2\u09BE\u0987\u09B2\u09BE\u09A4\u09C1\u09B2 \u0995\u09A6\u09B0 \u0995\u09CB\u09A8 \u09AE\u09BE\u09B8\u09C7 \u0986\u09B8\u09C7?",
    options: ["\u09B6\u09BE\u09AC\u09BE\u09A8", "\u09B0\u09AE\u099C\u09BE\u09A8", "\u099C\u09BF\u09B2\u09B9\u099C\u09CD\u099C", "\u09AE\u09C1\u09B9\u09B0\u09B0\u09AE"],
    correctIndex: 1,
    explanation: "\u09AE\u09B9\u09BF\u09AE\u09BE\u09A8\u09CD\u09AC\u09BF\u09A4 \u09B2\u09BE\u0987\u09B2\u09BE\u09A4\u09C1\u09B2 \u0995\u09A6\u09B0 \u09AA\u09AC\u09BF\u09A4\u09CD\u09B0 \u09B0\u09AE\u099C\u09BE\u09A8 \u09AE\u09BE\u09B8\u09C7\u09B0 \u09B6\u09C7\u09B7 \u09A6\u09B6\u0995\u09C7 \u0986\u09B8\u09C7\u0964"
  },
  {
    category: "Islamic",
    question: "\u0987\u09B8\u09B2\u09BE\u09AE\u09C7\u09B0 \u09AA\u099E\u09CD\u099A\u09B8\u09CD\u09A4\u09AE\u09CD\u09AD\u09C7\u09B0 \u09AE\u09A7\u09CD\u09AF\u09C7 \u09AF\u09BE\u0995\u09BE\u09A4 \u0995\u09A4\u09A4\u09AE \u09B8\u09CD\u09A4\u09AE\u09CD\u09AD?",
    options: ["\u09A6\u09CD\u09AC\u09BF\u09A4\u09C0\u09DF", "\u09A4\u09C3\u09A4\u09C0\u09DF", "\u099A\u09A4\u09C1\u09B0\u09CD\u09A5", "\u09AA\u099E\u09CD\u099A\u09AE"],
    correctIndex: 1,
    explanation: "\u0995\u09BE\u09B2\u09C7\u09AE\u09BE \u0993 \u09B8\u09BE\u09B2\u09BE\u09A4\u09C7\u09B0 \u09AA\u09B0 \u09AF\u09BE\u0995\u09BE\u09A4 \u0987\u09B8\u09B2\u09BE\u09AE\u09C7\u09B0 \u09A4\u09C3\u09A4\u09C0\u09DF \u09AE\u09C2\u09B2 \u09B8\u09CD\u09A4\u09AE\u09CD\u09AD\u0964"
  },
  {
    category: "Islamic",
    question: "\u09AA\u09AC\u09BF\u09A4\u09CD\u09B0 \u0995\u09BE\u09AC\u09BE \u09B6\u09B0\u09C0\u09AB \u0995\u09CB\u09A8 \u09B6\u09B9\u09B0\u09C7 \u0985\u09AC\u09B8\u09CD\u09A5\u09BF\u09A4?",
    options: ["\u09AE\u09A6\u09BF\u09A8\u09BE", "\u09AE\u0995\u09CD\u0995\u09BE", "\u099C\u09C7\u09B0\u09C1\u099C\u09BE\u09B2\u09C7\u09AE", "\u09A4\u09BE\u09DF\u09C7\u09AB"],
    correctIndex: 1,
    explanation: "\u09AE\u09B8\u099C\u09BF\u09A6\u09C1\u09B2 \u09B9\u09BE\u09B0\u09BE\u09AE \u0993 \u0995\u09BE\u09AC\u09BE \u09B6\u09B0\u09C0\u09AB \u09B8\u09CC\u09A6\u09BF \u0986\u09B0\u09AC\u09C7\u09B0 \u09AE\u0995\u09CD\u0995\u09BE \u09A8\u0997\u09B0\u09C0\u09A4\u09C7 \u0985\u09AC\u09B8\u09CD\u09A5\u09BF\u09A4\u0964"
  },
  {
    category: "Islamic",
    question: "\u09B9\u09AF\u09B0\u09A4 \u09AE\u09C1\u09B9\u09BE\u09AE\u09CD\u09AE\u09A6 (\u09B8\u09BE.)-\u098F\u09B0 \u0993\u09AA\u09B0 \u09B8\u09B0\u09CD\u09AC\u09AA\u09CD\u09B0\u09A5\u09AE \u0995\u09CB\u09A8 \u09B8\u09C2\u09B0\u09BE\u09B0 \u09AA\u09CD\u09B0\u09A5\u09AE \u09EB \u0986\u09DF\u09BE\u09A4 \u09A8\u09BE\u099C\u09BF\u09B2 \u09B9\u09DF?",
    options: ["\u09B8\u09C2\u09B0\u09BE \u09AB\u09BE\u09A4\u09BF\u09B9\u09BE", "\u09B8\u09C2\u09B0\u09BE \u0986\u09B2\u09BE\u0995", "\u09B8\u09C2\u09B0\u09BE \u09AE\u09C1\u09A6\u09CD\u09A6\u09BE\u09B8\u09B8\u09BF\u09B0", "\u09B8\u09C2\u09B0\u09BE \u0987\u0996\u09B2\u09BE\u09B8"],
    correctIndex: 1,
    explanation: "\u09B9\u09C7\u09B0\u09BE \u0997\u09C1\u09B9\u09BE\u09DF \u09B8\u09B0\u09CD\u09AC\u09AA\u09CD\u09B0\u09A5\u09AE \u09B8\u09C2\u09B0\u09BE \u0986\u09B2-\u0986\u09B2\u09BE\u0995\u09C7\u09B0 \u09AA\u09CD\u09B0\u09A5\u09AE \u09EB\u099F\u09BF \u0986\u09DF\u09BE\u09A4 \u09A8\u09BE\u099C\u09BF\u09B2 \u09B9\u09DF\u0964"
  },
  {
    category: "Islamic",
    question: '\u0995\u09CB\u09A8 \u09B8\u09C2\u09B0\u09BE\u09DF \u09A6\u09C1\u09AC\u09BE\u09B0 "\u09AC\u09BF\u09B8\u09AE\u09BF\u09B2\u09CD\u09B2\u09BE\u09B9\u09BF\u09B0 \u09B0\u09BE\u09B9\u09AE\u09BE\u09A8\u09BF\u09B0 \u09B0\u09BE\u09B9\u09BF\u09AE" \u098F\u09B8\u09C7\u099B\u09C7?',
    options: ["\u09B8\u09C2\u09B0\u09BE \u09A4\u09BE\u0993\u09AC\u09BE", "\u09B8\u09C2\u09B0\u09BE \u09A8\u09BE\u09AE\u09B2", "\u09B8\u09C2\u09B0\u09BE \u0995\u09BE\u09B9\u09BE\u09AB", "\u09B8\u09C2\u09B0\u09BE \u09AB\u09C1\u09B0\u0995\u09BE\u09A8"],
    correctIndex: 1,
    explanation: "\u09B8\u09C2\u09B0\u09BE \u0986\u09A8-\u09A8\u09BE\u09AE\u09B2\u09C7\u09B0 \u09B6\u09C1\u09B0\u09C1\u09A4\u09C7 \u098F\u09AC\u0982 \u09E9\u09E6 \u09A8\u09AE\u09CD\u09AC\u09B0 \u0986\u09DF\u09BE\u09A4\u09C7 \u09AE\u09CB\u099F \u09A6\u09C1\u09AC\u09BE\u09B0 \u09AC\u09BF\u09B8\u09AE\u09BF\u09B2\u09CD\u09B2\u09BE\u09B9 \u09B0\u09DF\u09C7\u099B\u09C7\u0964"
  },
  {
    category: "Islamic",
    question: "\u09AE\u09B8\u099C\u09BF\u09A6\u09C7 \u09A8\u09AC\u09AC\u09C0 \u0995\u09CB\u09A8 \u09B6\u09B9\u09B0\u09C7 \u0985\u09AC\u09B8\u09CD\u09A5\u09BF\u09A4?",
    options: ["\u09AE\u0995\u09CD\u0995\u09BE", "\u09AE\u09A6\u09BF\u09A8\u09BE", "\u09A6\u09BE\u09AE\u09C7\u09B8\u09CD\u0995", "\u09AC\u09BE\u0997\u09A6\u09BE\u09A6"],
    correctIndex: 1,
    explanation: "\u09A8\u09AC\u09C0 \u0995\u09B0\u09C0\u09AE (\u09B8\u09BE.) \u09A8\u09BF\u09B0\u09CD\u09AE\u09BF\u09A4 \u09AE\u09B8\u099C\u09BF\u09A6\u09C7 \u09A8\u09AC\u09AC\u09C0 \u09AE\u09A6\u09BF\u09A8\u09BE\u09DF \u0985\u09AC\u09B8\u09CD\u09A5\u09BF\u09A4\u0964"
  },
  {
    category: "General Knowledge",
    question: "\u09AC\u09BE\u0982\u09B2\u09BE\u09A6\u09C7\u09B6\u09C7\u09B0 \u09A6\u09C0\u09B0\u09CD\u0998\u09A4\u09AE \u09A8\u09A6\u09C0\u09B0 \u09A8\u09BE\u09AE \u0995\u09C0?",
    options: ["\u09AA\u09A6\u09CD\u09AE\u09BE", "\u09AE\u09C7\u0998\u09A8\u09BE", "\u09AF\u09AE\u09C1\u09A8\u09BE", "\u09B8\u09C1\u09B0\u09AE\u09BE"],
    correctIndex: 1,
    explanation: "\u09AE\u09C7\u0998\u09A8\u09BE \u09AC\u09BE\u0982\u09B2\u09BE\u09A6\u09C7\u09B6\u09C7\u09B0 \u09A6\u09C0\u09B0\u09CD\u0998\u09A4\u09AE \u0993 \u09AA\u09CD\u09B0\u09B6\u09B8\u09CD\u09A4\u09A4\u09AE \u09A8\u09A6\u09C0\u0964"
  },
  {
    category: "General Knowledge",
    question: "\u09B8\u09C2\u09B0\u09CD\u09AF \u09A5\u09C7\u0995\u09C7 \u09AA\u09C3\u09A5\u09BF\u09AC\u09C0\u09A4\u09C7 \u0986\u09B2\u09CB \u0986\u09B8\u09A4\u09C7 \u0986\u09A8\u09C1\u09AE\u09BE\u09A8\u09BF\u0995 \u0995\u09A4 \u09B8\u09AE\u09DF \u09B2\u09BE\u0997\u09C7?",
    options: ["\u09AA\u09CD\u09B0\u09BE\u09DF \u09E8 \u09AE\u09BF\u09A8\u09BF\u099F", "\u09AA\u09CD\u09B0\u09BE\u09DF \u09EE \u09AE\u09BF\u09A8\u09BF\u099F \u09E8\u09E6 \u09B8\u09C7\u0995\u09C7\u09A8\u09CD\u09A1", "\u09AA\u09CD\u09B0\u09BE\u09DF \u09E7\u09EB \u09AE\u09BF\u09A8\u09BF\u099F", "\u09AA\u09CD\u09B0\u09BE\u09DF \u09E7 \u0998\u09A3\u09CD\u099F\u09BE"],
    correctIndex: 1,
    explanation: "\u09B8\u09C2\u09B0\u09CD\u09AF \u09A5\u09C7\u0995\u09C7 \u09AA\u09C3\u09A5\u09BF\u09AC\u09C0\u09A4\u09C7 \u0986\u09B2\u09CB \u09AA\u09CC\u0981\u099B\u09BE\u09A4\u09C7 \u09AA\u09CD\u09B0\u09BE\u09DF \u09EE \u09AE\u09BF\u09A8\u09BF\u099F \u09E8\u09E6 \u09B8\u09C7\u0995\u09C7\u09A8\u09CD\u09A1 \u09B8\u09AE\u09DF \u09B2\u09BE\u0997\u09C7\u0964"
  },
  {
    category: "General Knowledge",
    question: "\u09AC\u09BF\u09B6\u09CD\u09AC\u09C7\u09B0 \u09AC\u09C3\u09B9\u09A4\u09CD\u09A4\u09AE \u09AE\u09B9\u09BE\u09B8\u09BE\u0997\u09B0 \u0995\u09CB\u09A8\u099F\u09BF?",
    options: ["\u0986\u099F\u09B2\u09BE\u09A8\u09CD\u099F\u09BF\u0995 \u09AE\u09B9\u09BE\u09B8\u09BE\u0997\u09B0", "\u09AD\u09BE\u09B0\u09A4 \u09AE\u09B9\u09BE\u09B8\u09BE\u0997\u09B0", "\u09AA\u09CD\u09B0\u09B6\u09BE\u09A8\u09CD\u09A4 \u09AE\u09B9\u09BE\u09B8\u09BE\u0997\u09B0", "\u0986\u09B0\u09CD\u0995\u099F\u09BF\u0995 \u09AE\u09B9\u09BE\u09B8\u09BE\u0997\u09B0"],
    correctIndex: 2,
    explanation: "\u09AA\u09CD\u09B0\u09B6\u09BE\u09A8\u09CD\u09A4 \u09AE\u09B9\u09BE\u09B8\u09BE\u0997\u09B0 \u09AA\u09C3\u09A5\u09BF\u09AC\u09C0\u09B0 \u09AC\u09C3\u09B9\u09A4\u09CD\u09A4\u09AE \u0993 \u0997\u09AD\u09C0\u09B0\u09A4\u09AE \u09AE\u09B9\u09BE\u09B8\u09BE\u0997\u09B0\u0964"
  },
  {
    category: "General Knowledge",
    question: "\u09AE\u09BE\u09A8\u09AC\u09A6\u09C7\u09B9\u09C7\u09B0 \u09B8\u09AC\u099A\u09C7\u09DF\u09C7 \u09AC\u09DC \u0985\u09AD\u09CD\u09AF\u09A8\u09CD\u09A4\u09B0\u09C0\u09A3 \u0985\u0999\u09CD\u0997 (Organ) \u0995\u09CB\u09A8\u099F\u09BF?",
    options: ["\u09B9\u09C3\u09CE\u09AA\u09BF\u09A3\u09CD\u09A1", "\u09AF\u0995\u09C3\u09CE (Liver)", "\u09AB\u09C1\u09B8\u09AB\u09C1\u09B8", "\u09AC\u09C3\u0995\u09CD\u0995 (Kidney)"],
    correctIndex: 1,
    explanation: "\u09AF\u0995\u09C3\u09CE \u09AC\u09BE \u09B2\u09BF\u09AD\u09BE\u09B0 \u09AE\u09BE\u09A8\u09AC\u09A6\u09C7\u09B9\u09C7\u09B0 \u09B8\u09AC\u099A\u09C7\u09DF\u09C7 \u09AC\u09DC \u0985\u09AD\u09CD\u09AF\u09A8\u09CD\u09A4\u09B0\u09C0\u09A3 \u0985\u0999\u09CD\u0997\u0964"
  },
  {
    category: "General Knowledge",
    question: "\u099C\u09BE\u09AA\u09BE\u09A8\u09C7\u09B0 \u09AE\u09C1\u09A6\u09CD\u09B0\u09BE\u09B0 \u09A8\u09BE\u09AE \u0995\u09C0?",
    options: ["\u0987\u0989\u09DF\u09BE\u09A8", "\u0993\u09A8", "\u0987\u09DF\u09C7\u09A8", "\u09B0\u09BF\u0999\u09CD\u0997\u09BF\u09A4"],
    correctIndex: 2,
    explanation: "\u099C\u09BE\u09AA\u09BE\u09A8\u09C7\u09B0 \u099C\u09BE\u09A4\u09C0\u09DF \u09AE\u09C1\u09A6\u09CD\u09B0\u09BE\u09B0 \u09A8\u09BE\u09AE \u0987\u09DF\u09C7\u09A8 (JPY)\u0964"
  },
  {
    category: "General Knowledge",
    question: "\u09AA\u09C3\u09A5\u09BF\u09AC\u09C0\u09B0 \u09AC\u09BE\u09DF\u09C1\u09AE\u09A3\u09CD\u09A1\u09B2\u09C7 \u09B8\u09AC\u099A\u09C7\u09DF\u09C7 \u09AC\u09C7\u09B6\u09BF \u09AA\u09B0\u09BF\u09AE\u09BE\u09A3\u09C7 \u0995\u09CB\u09A8 \u0997\u09CD\u09AF\u09BE\u09B8 \u09A5\u09BE\u0995\u09C7?",
    options: ["\u0985\u0995\u09CD\u09B8\u09BF\u099C\u09C7\u09A8", "\u09A8\u09BE\u0987\u099F\u09CD\u09B0\u09CB\u099C\u09C7\u09A8", "\u0995\u09BE\u09B0\u09CD\u09AC\u09A8 \u09A1\u09BE\u0987-\u0985\u0995\u09CD\u09B8\u09BE\u0987\u09A1", "\u0986\u09B0\u09CD\u0997\u09A8"],
    correctIndex: 1,
    explanation: "\u09AA\u09C3\u09A5\u09BF\u09AC\u09C0\u09B0 \u09AC\u09BE\u09DF\u09C1\u09AE\u09A3\u09CD\u09A1\u09B2\u09C7\u09B0 \u09AA\u09CD\u09B0\u09BE\u09DF \u09ED\u09EE% \u09B9\u09B2\u09CB \u09A8\u09BE\u0987\u099F\u09CD\u09B0\u09CB\u099C\u09C7\u09A8 \u0997\u09CD\u09AF\u09BE\u09B8\u0964"
  },
  {
    category: "General Knowledge",
    question: "\u09AC\u09BE\u0982\u09B2\u09BE\u09A6\u09C7\u09B6\u09C7\u09B0 \u099C\u09BE\u09A4\u09C0\u09DF \u09AB\u09C1\u09B2\u09C7\u09B0 \u09AC\u09C8\u099C\u09CD\u099E\u09BE\u09A8\u09BF\u0995 \u09A8\u09BE\u09AE \u0995\u09C0?",
    options: ["Nymphaea nouchali", "Nelumbo nucifera", "Mangifera indica", "Artocarpus heterophyllus"],
    correctIndex: 0,
    explanation: "\u09AC\u09BE\u0982\u09B2\u09BE\u09A6\u09C7\u09B6\u09C7\u09B0 \u099C\u09BE\u09A4\u09C0\u09DF \u09AB\u09C1\u09B2 \u09B6\u09BE\u09AA\u09B2\u09BE\u09B0 \u09AC\u09C8\u099C\u09CD\u099E\u09BE\u09A8\u09BF\u0995 \u09A8\u09BE\u09AE Nymphaea nouchali\u0964"
  },
  {
    category: "General Knowledge",
    question: "\u0986\u09A8\u09CD\u09A4\u09B0\u09CD\u099C\u09BE\u09A4\u09BF\u0995 \u09AE\u09BE\u09A4\u09C3\u09AD\u09BE\u09B7\u09BE \u09A6\u09BF\u09AC\u09B8 \u09AA\u09CD\u09B0\u09A4\u09BF \u09AC\u099B\u09B0 \u0995\u09AC\u09C7 \u09AA\u09BE\u09B2\u09BF\u09A4 \u09B9\u09DF?",
    options: ["\u09E7\u09EC \u09A1\u09BF\u09B8\u09C7\u09AE\u09CD\u09AC\u09B0", "\u09E8\u09E7 \u09AB\u09C7\u09AC\u09CD\u09B0\u09C1\u09DF\u09BE\u09B0\u09BF", "\u09E8\u09EC \u09AE\u09BE\u09B0\u09CD\u099A", "\u09EE \u09AE\u09BE\u09B0\u09CD\u099A"],
    correctIndex: 1,
    explanation: "\u09E7\u09EF\u09EB\u09E8 \u09B8\u09BE\u09B2\u09C7\u09B0 \u09AD\u09BE\u09B7\u09BE \u0986\u09A8\u09CD\u09A6\u09CB\u09B2\u09A8\u09C7\u09B0 \u09B8\u09CD\u09AE\u09B0\u09A3\u09C7 \u09E8\u09E7 \u09AB\u09C7\u09AC\u09CD\u09B0\u09C1\u09DF\u09BE\u09B0\u09BF \u0986\u09A8\u09CD\u09A4\u09B0\u09CD\u099C\u09BE\u09A4\u09BF\u0995 \u09AE\u09BE\u09A4\u09C3\u09AD\u09BE\u09B7\u09BE \u09A6\u09BF\u09AC\u09B8 \u09AA\u09BE\u09B2\u09BF\u09A4 \u09B9\u09DF\u0964"
  },
  {
    category: "General Knowledge",
    question: "\u0995\u09AE\u09CD\u09AA\u09BF\u0989\u099F\u09BE\u09B0\u09C7\u09B0 \u09AE\u09B8\u09CD\u09A4\u09BF\u09B7\u09CD\u0995 (Brain of Computer) \u0995\u09BE\u0995\u09C7 \u09AC\u09B2\u09BE \u09B9\u09DF?",
    options: ["RAM", "CPU", "Hard Disk", "Monitor"],
    correctIndex: 1,
    explanation: "\u09B8\u09C7\u09A8\u09CD\u099F\u09CD\u09B0\u09BE\u09B2 \u09AA\u09CD\u09B0\u09B8\u09C7\u09B8\u09BF\u0982 \u0987\u0989\u09A8\u09BF\u099F (CPU)-\u0995\u09C7 \u0995\u09AE\u09CD\u09AA\u09BF\u0989\u099F\u09BE\u09B0\u09C7\u09B0 \u09AE\u09B8\u09CD\u09A4\u09BF\u09B7\u09CD\u0995 \u09AC\u09B2\u09BE \u09B9\u09DF\u0964"
  },
  {
    category: "General Knowledge",
    question: "\u09AC\u09BF\u09B6\u09CD\u09AC\u09C7\u09B0 \u09B8\u09B0\u09CD\u09AC\u09CB\u099A\u09CD\u099A \u09AA\u09B0\u09CD\u09AC\u09A4\u09B6\u09C3\u0999\u09CD\u0997 \u09AE\u09BE\u0989\u09A8\u09CD\u099F \u098F\u09AD\u09BE\u09B0\u09C7\u09B8\u09CD\u099F \u0995\u09CB\u09A8 \u09A6\u09C7\u09B6\u09C7 \u0985\u09AC\u09B8\u09CD\u09A5\u09BF\u09A4?",
    options: ["\u09AD\u09BE\u09B0\u09A4 \u0993 \u09AD\u09C1\u099F\u09BE\u09A8", "\u09A8\u09C7\u09AA\u09BE\u09B2 \u0993 \u099A\u09C0\u09A8 (\u09A4\u09BF\u09AC\u09CD\u09AC\u09A4)", "\u09AA\u09BE\u0995\u09BF\u09B8\u09CD\u09A4\u09BE\u09A8", "\u09AE\u09BF\u09DF\u09BE\u09A8\u09AE\u09BE\u09B0"],
    correctIndex: 1,
    explanation: "\u09AE\u09BE\u0989\u09A8\u09CD\u099F \u098F\u09AD\u09BE\u09B0\u09C7\u09B8\u09CD\u099F \u09A8\u09C7\u09AA\u09BE\u09B2 \u0993 \u099A\u09C0\u09A8\u09C7\u09B0 \u09A4\u09BF\u09AC\u09CD\u09AC\u09A4 \u09B8\u09C0\u09AE\u09BE\u09A8\u09CD\u09A4\u09C7 \u0985\u09AC\u09B8\u09CD\u09A5\u09BF\u09A4\u0964"
  },
  {
    category: "General Knowledge",
    question: "\u099C\u09B2\u09C7\u09B0 \u09B0\u09BE\u09B8\u09BE\u09DF\u09A8\u09BF\u0995 \u09B8\u0982\u0995\u09C7\u09A4 (Chemical Formula) \u0995\u09CB\u09A8\u099F\u09BF?",
    options: ["CO\u2082", "H\u2082O", "NaCl", "O\u2082"],
    correctIndex: 1,
    explanation: "\u09AC\u09BF\u09B6\u09C1\u09A6\u09CD\u09A7 \u09AA\u09BE\u09A8\u09BF\u09B0 \u09B0\u09BE\u09B8\u09BE\u09DF\u09A8\u09BF\u0995 \u09B8\u0982\u0995\u09C7\u09A4 \u09B9\u09B2\u09CB H\u2082O\u0964"
  },
  {
    category: "General Knowledge",
    question: "\u09B8\u09CC\u09B0\u099C\u0997\u09A4\u09C7\u09B0 \u09B8\u09AC\u099A\u09C7\u09DF\u09C7 \u09AC\u09DC \u0997\u09CD\u09B0\u09B9\u09C7\u09B0 \u09A8\u09BE\u09AE \u0995\u09C0?",
    options: ["\u09B6\u09A8\u09BF", "\u09AC\u09C3\u09B9\u09B8\u09CD\u09AA\u09A4\u09BF", "\u09AE\u0999\u09CD\u0997\u09B2", "\u09A8\u09C7\u09AA\u099A\u09C1\u09A8"],
    correctIndex: 1,
    explanation: "\u09AC\u09C3\u09B9\u09B8\u09CD\u09AA\u09A4\u09BF (Jupiter) \u09B8\u09CC\u09B0\u099C\u0997\u09A4\u09C7\u09B0 \u09AC\u09C3\u09B9\u09A4\u09CD\u09A4\u09AE \u0997\u09CD\u09B0\u09B9\u0964"
  }
];
function decodeHtmlEntities(str) {
  return str.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n))).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}
async function fetchOpenTriviaQuestions(count = 2) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `https://opentdb.com/api.php?amount=${count}&category=9&type=multiple`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return [];
    const data = await res.json();
    if (data.response_code !== 0 || !Array.isArray(data.results)) return [];
    return data.results.map((item, idx) => {
      const correct = decodeHtmlEntities(item.correct_answer);
      const opts = [correct, ...item.incorrect_answers.map(decodeHtmlEntities)].sort(
        () => Math.random() - 0.5
      );
      return {
        id: `otdb-${Date.now()}-${idx}`,
        category: "General Knowledge",
        question: decodeHtmlEntities(item.question),
        options: opts,
        correctIndex: opts.indexOf(correct),
        explanation: `Correct Answer: ${correct}`
      };
    });
  } catch {
    return [];
  }
}
async function buildDailyQuizForDate(dateKey, customBank) {
  const rng = makeRng(`quiz-${dateKey}`);
  const islamic = CURATED_QUIZ_BANK.filter((q) => q.category === "Islamic");
  const gk = CURATED_QUIZ_BANK.filter((q) => q.category === "General Knowledge");
  const pick = (arr, n) => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, n);
  };
  const chosenIslamic = pick(islamic, 4).map((q, i) => ({
    ...q,
    id: `${dateKey}-isl-${i}`
  }));
  const chosenGk = pick(gk, 3).map((q, i) => ({
    ...q,
    id: `${dateKey}-gk-${i}`
  }));
  const liveTrivia = await fetchOpenTriviaQuestions(2);
  const customToday = customBank.slice(0, 2);
  const questions = [...chosenIslamic, ...chosenGk, ...liveTrivia, ...customToday];
  return {
    date: dateKey,
    publishedAt: (/* @__PURE__ */ new Date()).toISOString(),
    questions,
    sourceNote: liveTrivia.length > 0 ? "Islamic & General Knowledge Bank + Live Open Trivia DB" : "Curated Islamic & General Knowledge Bank"
  };
}
function pruneQuizDays(days, todayKey) {
  return days.filter((d) => {
    const age = daysBetweenDateKeys(d.date, todayKey);
    return age >= 0 && age <= RETENTION_DAYS;
  }).sort((a, b) => b.date.localeCompare(a.date));
}
async function getDailyQuizPublic(forceRefreshToday = false) {
  const flags = await getFeatureFlags();
  const todayKey = getBdDateKey(0);
  const state = await readExtJson(EXT_KEYS.quiz, {
    days: [],
    customBank: []
  });
  let days = pruneQuizDays(state.days || [], todayKey);
  let today = days.find((d) => d.date === todayKey);
  if (!today || forceRefreshToday) {
    today = await buildDailyQuizForDate(todayKey, state.customBank || []);
    days = pruneQuizDays([today, ...days.filter((d) => d.date !== todayKey)], todayKey);
    await writeExtJson(EXT_KEYS.quiz, {
      days,
      customBank: state.customBank || []
    });
  } else if (days.length !== (state.days || []).length) {
    await writeExtJson(EXT_KEYS.quiz, {
      days,
      customBank: state.customBank || []
    });
  }
  return {
    enabled: flags.daily_quiz_enabled,
    today,
    archive: days.filter((d) => d.date !== todayKey),
    retentionDays: RETENTION_DAYS
  };
}
async function addCustomQuizQuestion(q) {
  const state = await readExtJson(EXT_KEYS.quiz, {
    days: [],
    customBank: []
  });
  const entry = {
    ...q,
    id: `custom-${crypto4.randomUUID().slice(0, 8)}`
  };
  const customBank = [entry, ...state.customBank || []].slice(0, 20);
  const todayKey = getBdDateKey(0);
  const updatedDays = (state.days || []).map(
    (d) => d.date === todayKey ? { ...d, questions: [...d.questions, entry] } : d
  );
  await writeExtJson(EXT_KEYS.quiz, {
    days: pruneQuizDays(updatedDays, todayKey),
    customBank
  });
  return getDailyQuizPublic(false);
}
async function cleanupOldQuizzes() {
  const todayKey = getBdDateKey(0);
  const state = await readExtJson(EXT_KEYS.quiz, {
    days: [],
    customBank: []
  });
  const days = pruneQuizDays(state.days || [], todayKey);
  await writeExtJson(EXT_KEYS.quiz, {
    days,
    customBank: state.customBank || []
  });
  return getDailyQuizPublic(false);
}
function generateDailySudoku6x6(dateKey) {
  const rng = makeRng(`sudoku-${dateKey}`);
  const base = [
    [1, 2, 3, 4, 5, 6],
    [4, 5, 6, 1, 2, 3],
    [2, 3, 1, 5, 6, 4],
    [5, 6, 4, 2, 3, 1],
    [3, 1, 2, 6, 4, 5],
    [6, 4, 5, 3, 1, 2]
  ];
  const digits = [1, 2, 3, 4, 5, 6];
  for (let i = digits.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [digits[i], digits[j]] = [digits[j], digits[i]];
  }
  const mapDigit = (v) => digits[v - 1];
  const grid = base.map((row) => row.map(mapDigit));
  for (const b of [0, 2, 4]) {
    if (rng() > 0.5) {
      [grid[b], grid[b + 1]] = [grid[b + 1], grid[b]];
    }
  }
  const bands = [0, 1, 2];
  for (let i = bands.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [bands[i], bands[j]] = [bands[j], bands[i]];
  }
  const solution = bands.flatMap((b) => [grid[b * 2], grid[b * 2 + 1]]);
  const given = solution.map((row) => [...row]);
  const coords = [];
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) coords.push([r, c]);
  }
  for (let i = coords.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [coords[i], coords[j]] = [coords[j], coords[i]];
  }
  for (let k = 0; k < 18; k++) {
    const [r, c] = coords[k];
    given[r][c] = 0;
  }
  return { size: 6, given, solution };
}
function generateDailyMath(dateKey) {
  const rng = makeRng(`math-${dateKey}`);
  const rInt = (min, max) => Math.floor(rng() * (max - min + 1)) + min;
  const a1 = rInt(14, 48);
  const b1 = rInt(12, 39);
  const a2 = rInt(6, 14);
  const b2 = rInt(7, 15);
  const c2 = rInt(5, 22);
  const pct = [10, 20, 25, 50][rInt(0, 3)];
  const baseAmt = rInt(2, 9) * 100;
  const seqStart = rInt(3, 9);
  const seqStep = rInt(4, 9);
  const eqX = rInt(4, 15);
  const eqCoef = rInt(2, 5);
  const eqAdd = rInt(5, 18);
  const eqTotal = eqCoef * eqX + eqAdd;
  return [
    {
      id: `${dateKey}-m1`,
      prompt: `${a1} + ${b1} = ?`,
      answer: a1 + b1,
      hint: "Add tens first, then units."
    },
    {
      id: `${dateKey}-m2`,
      prompt: `(${a2} \xD7 ${b2}) + ${c2} = ?`,
      answer: a2 * b2 + c2,
      hint: "Multiply inside parentheses before adding."
    },
    {
      id: `${dateKey}-m3`,
      prompt: `What is ${pct}% of ${baseAmt}?`,
      answer: Math.round(pct / 100 * baseAmt),
      hint: `${pct}% = ${pct}/100 \xD7 ${baseAmt}.`
    },
    {
      id: `${dateKey}-m4`,
      prompt: `Next number in sequence: ${seqStart}, ${seqStart + seqStep}, ${seqStart + seqStep * 2}, ${seqStart + seqStep * 3}, ?`,
      answer: seqStart + seqStep * 4,
      hint: `Each step increases by ${seqStep}.`
    },
    {
      id: `${dateKey}-m5`,
      prompt: `Solve for x: ${eqCoef}x + ${eqAdd} = ${eqTotal}`,
      answer: eqX,
      hint: `Subtract ${eqAdd} from ${eqTotal}, then divide by ${eqCoef}.`
    }
  ];
}
var DAILY_WORD_POOL = [
  { answer: "QURAN", category: "Islamic", hint: "Holy Book of Islam" },
  { answer: "SALAH", category: "Islamic", hint: "Five daily prayers" },
  { answer: "ZAKAT", category: "Islamic", hint: "Charity pillar of Islam" },
  { answer: "MAKKAH", category: "Islamic", hint: "City of the Kaaba" },
  { answer: "GENIE", category: "Shopping", hint: "First word of this store" },
  { answer: "MARKET", category: "Shopping", hint: "Place where goods are bought" },
  { answer: "DELIVER", category: "Shopping", hint: "Bringing an order to your door" },
  { answer: "SYLHET", category: "Geography", hint: "Tea-garden division in Bangladesh" },
  { answer: "DHAKA", category: "Geography", hint: "Capital city of Bangladesh" },
  { answer: "RIVER", category: "Nature", hint: "Flowing freshwater stream" },
  { answer: "PLANET", category: "Science", hint: "Earth is one orbiting the Sun" },
  { answer: "ORBIT", category: "Science", hint: "Curved path around a star" },
  { answer: "LOGIC", category: "Brain", hint: "Reasoning used to solve puzzles" },
  { answer: "NUMBER", category: "Math", hint: "Used in counting and Sudoku" },
  { answer: "RAINBOW", category: "Weather", hint: "Seven colors after rain" }
];
function generateDailyWords(dateKey) {
  const rng = makeRng(`words-${dateKey}`);
  const copy = [...DAILY_WORD_POOL];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, 4).map((item, idx) => {
    const chars = item.answer.split("");
    for (let i = chars.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    const scrambled = chars.join("") === item.answer ? chars.slice().reverse().join("") : chars.join("");
    return {
      id: `${dateKey}-w-${idx}`,
      scrambled,
      answer: item.answer,
      category: item.category,
      hint: item.hint
    };
  });
}
function buildDailyPuzzleForDate(dateKey) {
  return {
    date: dateKey,
    publishedAt: (/* @__PURE__ */ new Date()).toISOString(),
    sudoku: generateDailySudoku6x6(dateKey),
    math: generateDailyMath(dateKey),
    wordPuzzle: generateDailyWords(dateKey)
  };
}
function prunePuzzleDays(days, todayKey) {
  return days.filter((d) => {
    const age = daysBetweenDateKeys(d.date, todayKey);
    return age >= 0 && age <= RETENTION_DAYS;
  }).sort((a, b) => b.date.localeCompare(a.date));
}
async function getDailyPuzzlePublic() {
  const flags = await getFeatureFlags();
  const todayKey = getBdDateKey(0);
  const state = await readExtJson(EXT_KEYS.puzzle, { days: [] });
  let days = prunePuzzleDays(state.days || [], todayKey);
  let today = days.find((d) => d.date === todayKey);
  if (!today) {
    today = buildDailyPuzzleForDate(todayKey);
    days = prunePuzzleDays([today, ...days], todayKey);
    await writeExtJson(EXT_KEYS.puzzle, { days });
  } else if (days.length !== (state.days || []).length) {
    await writeExtJson(EXT_KEYS.puzzle, { days });
  }
  return {
    enabled: flags.puzzle_zone_enabled,
    today,
    archive: days.filter((d) => d.date !== todayKey),
    retentionDays: RETENTION_DAYS
  };
}
async function cleanupOldPuzzles() {
  const todayKey = getBdDateKey(0);
  const state = await readExtJson(EXT_KEYS.puzzle, { days: [] });
  const days = prunePuzzleDays(state.days || [], todayKey);
  await writeExtJson(EXT_KEYS.puzzle, { days });
  return getDailyPuzzlePublic();
}
function validatePublicNewsUrl(raw) {
  let parsed;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return { ok: false, error: "Please enter a valid https:// news website or RSS feed URL." };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: "Only http:// and https:// URLs are allowed." };
  }
  const host = parsed.hostname.toLowerCase();
  if (host === "localhost" || host === "0.0.0.0" || host === "::1" || host.endsWith(".local") || host.endsWith(".internal") || host.startsWith("127.") || host.startsWith("10.") || host.startsWith("192.168.") || host.startsWith("169.254.") || /^172\.(1[6-9]|2\d|3[01])\./.test(host)) {
    return { ok: false, error: "Private or local network URLs are not permitted." };
  }
  return { ok: true, url: parsed.toString(), host };
}
function normalizeRootHost(urlStr) {
  try {
    return new URL(urlStr).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}
async function ensureNewsSeeded(rawState) {
  let state = {
    config: {
      auto_collect: rawState.config?.auto_collect ?? true,
      auto_publish_verified: rawState.config?.auto_publish_verified ?? true,
      expiry_hours: Math.min(24, Math.max(1, Number(rawState.config?.expiry_hours) || DEFAULT_NEWS_EXPIRY_HOURS)),
      archive_retention_days: 0
    },
    sources: Array.isArray(rawState.sources) ? rawState.sources : [],
    articles: Array.isArray(rawState.articles) ? rawState.articles : [],
    expiredKeys: Array.isArray(rawState.expiredKeys) ? rawState.expiredKeys : [],
    seeded20BdV1: Boolean(rawState.seeded20BdV1),
    migrated24hV1: Boolean(rawState.migrated24hV1),
    lastCollectedAt: rawState.lastCollectedAt || null
  };
  let changed = false;
  if (!state.seeded20BdV1) {
    const existingHosts = new Set(state.sources.map((s) => normalizeRootHost(s.url)).filter(Boolean));
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const additions = [];
    for (const seed of DEFAULT_BD_NEWS_CHANNEL_SEEDS) {
      const seedHost = normalizeRootHost(seed.url);
      if (seedHost && !existingHosts.has(seedHost)) {
        existingHosts.add(seedHost);
        additions.push({
          id: seed.id,
          name: seed.name,
          url: seed.url,
          trusted: true,
          is_active: true,
          last_checked_at: null,
          last_status: "pending",
          last_message: "Added news channel \u2014 click Collect & Verify News Now.",
          created_at: nowIso
        });
      }
    }
    state = {
      ...state,
      config: {
        ...state.config,
        expiry_hours: DEFAULT_NEWS_EXPIRY_HOURS,
        archive_retention_days: 0
      },
      sources: [...state.sources, ...additions],
      seeded20BdV1: true
    };
    changed = true;
  }
  if (!state.migrated24hV1) {
    const targetHours = DEFAULT_NEWS_EXPIRY_HOURS;
    const expiryMs = targetHours * 60 * 60 * 1e3;
    const nowMs = Date.now();
    const updatedArticles = state.articles.map((a) => {
      if (a.status === "archived") return a;
      const pubMs = Date.parse(a.published_at);
      const colMs = Date.parse(a.collected_at);
      const anchor = !Number.isNaN(pubMs) ? Math.min(pubMs, nowMs) : !Number.isNaN(colMs) ? colMs : nowMs;
      return {
        ...a,
        expires_at: new Date(anchor + expiryMs).toISOString()
      };
    });
    state = {
      ...state,
      config: {
        ...state.config,
        expiry_hours: targetHours,
        archive_retention_days: 0
      },
      articles: updatedArticles,
      migrated24hV1: true
    };
    changed = true;
  }
  if (changed) {
    await writeExtJson(EXT_KEYS.news, state);
  }
  return state;
}
function runNewsLifecycle(state) {
  const now = Date.now();
  const expiryHours = Math.min(24, Math.max(1, Number(state.config.expiry_hours) || DEFAULT_NEWS_EXPIRY_HOURS));
  const expiryMs = expiryHours * 60 * 60 * 1e3;
  let changed = false;
  const kept = [];
  const expiredSet = new Set(state.expiredKeys || []);
  const markExpired = (item) => {
    if (item.link) {
      expiredSet.add(item.link.toLowerCase());
    }
    changed = true;
  };
  for (const item of state.articles) {
    if (item.status === "archived") {
      markExpired(item);
      continue;
    }
    const expMs = Date.parse(item.expires_at);
    const pubMs = Date.parse(item.published_at);
    const colMs = Date.parse(item.collected_at);
    if (item.status === "published") {
      const pastExpiry = !Number.isNaN(expMs) && now >= expMs;
      const pastWindowSinceCollected = !Number.isNaN(colMs) && now - colMs >= expiryMs;
      const pastWindowSincePublished = !Number.isNaN(pubMs) && now - pubMs >= expiryMs;
      if (pastExpiry || pastWindowSinceCollected || pastWindowSincePublished) {
        markExpired(item);
        continue;
      }
      kept.push(item);
      continue;
    }
    if (!Number.isNaN(colMs) && now - colMs >= expiryMs || !Number.isNaN(pubMs) && now - pubMs >= expiryMs) {
      markExpired(item);
      continue;
    }
    kept.push(item);
  }
  const trimmedExpiredKeys = Array.from(expiredSet).slice(-600);
  if (trimmedExpiredKeys.length !== (state.expiredKeys || []).length) {
    changed = true;
  }
  return {
    state: { ...state, articles: kept, expiredKeys: trimmedExpiredKeys },
    changed
  };
}
function cleanArticleText(raw, sourceName, sourceHost, preserveParagraphs) {
  if (!raw) return "";
  let text = raw;
  if (preserveParagraphs) {
    text = text.replace(/<\/(p|div|h[1-6]|li|blockquote)>/gi, "\n\n").replace(/<br\s*\/?>/gi, "\n");
  }
  text = text.replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#039;|&apos;|&rsquo;|&lsquo;/gi, "'").replace(/&rdquo;|&ldquo;/gi, '"').replace(/&mdash;|&ndash;/gi, "\u2014").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
    const code = parseInt(hex, 16);
    return Number.isFinite(code) ? String.fromCharCode(code) : "";
  }).replace(/&#(\d+);/g, (_m, n) => {
    const code = Number(n);
    return Number.isFinite(code) ? String.fromCharCode(code) : "";
  }).replace(/<[^>]*>/g, preserveParagraphs ? "" : " ");
  text = text.replace(/The post[\s\S]*?appeared first on[\s\S]*$/i, "").replace(/Read more[\s\S]*$/i, "").replace(/https?:\/\/\S+/gi, "").replace(/\bwww\.[a-z0-9.-]+\.[a-z]{2,}\S*/gi, "");
  if (sourceHost) {
    const escapedHost = sourceHost.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    text = text.replace(new RegExp(`\\b(?:www\\.)?${escapedHost}\\b`, "gi"), "");
  }
  if (sourceName) {
    const baseName = sourceName.replace(/\([^)]*\)/g, "").trim();
    if (baseName.length >= 3) {
      const escapedName = baseName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      text = text.replace(new RegExp(`\\s*[\\-|\u2014|:]\\s*${escapedName}\\s*$`, "gi"), "").replace(new RegExp(`^\\s*${escapedName}\\s*[\\-|\u2014|:]\\s*`, "gi"), "");
    }
  }
  if (preserveParagraphs) {
    text = text.split(/\n{2,}/).map((para) => para.replace(/[ \t\r\n]+/g, " ").trim()).filter(Boolean).join("\n\n");
  } else {
    text = text.replace(/\s+/g, " ").trim();
  }
  return text;
}
function extractXmlTagRaw(block, tagName) {
  const re = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i");
  const m = block.match(re);
  if (!m) return "";
  let content = m[1].trim();
  const cdata = content.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i);
  if (cdata) content = cdata[1];
  return content;
}
var BLOCKED_NEWS_IMAGE_PATTERNS = /(?:\/|_|-)(?:logo|favicon|sprite|pixel|tracking|tracker|beacon|ad-banner|ads?|banner|badge|button|social|share-default|default-image|placeholder|no-?image|fallback|watermark|genie-bazar|vercel|google[-_]?news)(?:[./_?&#-]|$)/i;
function extractXmlAttr(tag, attrName) {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*["']([^"']+)["']`, "i");
  const m = tag.match(re);
  return m ? decodeHtmlEntities(m[1]).trim() : "";
}
function sanitizeNewsImageUrl(rawUrl, baseUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  let cleaned = decodeHtmlEntities(rawUrl).trim();
  if (!cleaned) return null;
  if (/^(data:|javascript:|vbscript:|blob:)/i.test(cleaned)) return null;
  let resolved = cleaned;
  if (cleaned.startsWith("//")) {
    resolved = `https:${cleaned}`;
  } else if (!/^https?:\/\//i.test(cleaned)) {
    if (!baseUrl) return null;
    try {
      resolved = new URL(cleaned, baseUrl).toString();
    } catch {
      return null;
    }
  }
  if (resolved.startsWith("http://")) {
    resolved = `https://${resolved.slice("http://".length)}`;
  }
  const check = validatePublicNewsUrl(resolved);
  if (!check.ok) return null;
  let parsed;
  try {
    parsed = new URL(check.url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  const pathLower = parsed.pathname.toLowerCase();
  if (/\.(svg|ico|gif|bmp|avif\.txt|js|css|html?|php)$/i.test(pathLower)) {
    return null;
  }
  if (BLOCKED_NEWS_IMAGE_PATTERNS.test(parsed.pathname + parsed.search)) {
    return null;
  }
  if (parsed.hostname.toLowerCase().endsWith("dhakapost.com") && parsed.searchParams.has("cid")) {
    parsed.searchParams.delete("cid");
  }
  return parsed.toString();
}
var KNOWN_SOURCE_DISPLAY_NAMES = {
  "prothomalo.com": "\u09AA\u09CD\u09B0\u09A5\u09AE \u0986\u09B2\u09CB",
  "dhakapost.com": "\u09A2\u09BE\u0995\u09BE \u09AA\u09CB\u09B8\u09CD\u099F",
  "dailyjanakantha.com": "\u099C\u09A8\u0995\u09A3\u09CD\u09A0",
  "jagonews24.com": "\u099C\u09BE\u0997\u09CB \u09A8\u09BF\u0989\u099C \u09E8\u09EA",
  "somoynews.tv": "\u09B8\u09AE\u09DF \u09A8\u09BF\u0989\u099C",
  "somoynews.com.bd": "\u09B8\u09AE\u09DF \u09A8\u09BF\u0989\u099C",
  "barta24.com": "\u09AC\u09BE\u09B0\u09CD\u09A4\u09BE\u09E8\u09EA",
  "risingbd.com": "\u09B0\u09BE\u0987\u099C\u09BF\u0982\u09AC\u09BF\u09A1\u09BF",
  "banglatribune.com": "\u09AC\u09BE\u0982\u09B2\u09BE \u099F\u09CD\u09B0\u09BF\u09AC\u09BF\u0989\u09A8",
  "bd-pratidin.com": "\u09AC\u09BE\u0982\u09B2\u09BE\u09A6\u09C7\u09B6 \u09AA\u09CD\u09B0\u09A4\u09BF\u09A6\u09BF\u09A8",
  "jugantor.com": "\u09AF\u09C1\u0997\u09BE\u09A8\u09CD\u09A4\u09B0",
  "kalerkantho.com": "\u0995\u09BE\u09B2\u09C7\u09B0 \u0995\u09A3\u09CD\u09A0",
  "samakal.com": "\u09B8\u09AE\u0995\u09BE\u09B2",
  "ittefaq.com.bd": "\u0987\u09A4\u09CD\u09A4\u09C7\u09AB\u09BE\u0995",
  "thedailystar.net": "The Daily Star",
  "bdnews24.com": "\u09AC\u09BF\u09A1\u09BF\u09A8\u09BF\u0989\u099C \u099F\u09CB\u09AF\u09BC\u09C7\u09A8\u09CD\u099F\u09BF\u09AB\u09CB\u09B0",
  "news24bd.tv": "\u09A8\u09BF\u0989\u099C\u09E8\u09EA"
};
function cleanSourceCreditLabel(rawCredit, fallbackSourceName, fallbackSourceUrl) {
  const candidates = [rawCredit, fallbackSourceName, fallbackSourceUrl];
  for (const cand of candidates) {
    const trimmed = String(cand || "").replace(/\([^)]*\)/g, "").trim();
    if (!trimmed) continue;
    if (/^https?:\/\//i.test(trimmed)) {
      const host = normalizeRootHost(trimmed);
      if (host && KNOWN_SOURCE_DISPLAY_NAMES[host]) return KNOWN_SOURCE_DISPLAY_NAMES[host];
      if (host) return host;
      continue;
    }
    const lowerHost = trimmed.toLowerCase();
    if (KNOWN_SOURCE_DISPLAY_NAMES[lowerHost]) {
      return KNOWN_SOURCE_DISPLAY_NAMES[lowerHost];
    }
    return trimmed.slice(0, 60);
  }
  return "Verified News Source";
}
function extractSourceCredit(sourceName, sourceUrl) {
  return cleanSourceCreditLabel("", sourceName, sourceUrl);
}
function extractBestRssImage(itemXml, baseUrl) {
  const mediaTags = itemXml.match(/<media:content\b[^>]*>/gi) || [];
  let bestMediaUrl = null;
  let bestMediaScore = -1;
  for (const tag of mediaTags) {
    const medium = extractXmlAttr(tag, "medium").toLowerCase();
    const type = extractXmlAttr(tag, "type").toLowerCase();
    if (medium === "video" || medium === "audio" || type.startsWith("video/") || type.startsWith("audio/")) {
      continue;
    }
    const rawUrl = extractXmlAttr(tag, "url");
    const safeUrl = sanitizeNewsImageUrl(rawUrl, baseUrl);
    if (!safeUrl) continue;
    const width = Number(extractXmlAttr(tag, "width")) || 0;
    const height = Number(extractXmlAttr(tag, "height")) || 0;
    if (width > 0 && width < 200) continue;
    const score = width > 0 ? width * (height > 0 ? Math.min(height, 2e3) : 1) : 600;
    if (score > bestMediaScore) {
      bestMediaScore = score;
      bestMediaUrl = safeUrl;
    }
  }
  if (bestMediaUrl) return bestMediaUrl;
  const enclosures = itemXml.match(/<enclosure\b[^>]*>/gi) || [];
  for (const tag of enclosures) {
    const type = extractXmlAttr(tag, "type").toLowerCase();
    const rawUrl = extractXmlAttr(tag, "url");
    if (type && !type.startsWith("image/")) continue;
    if (!type && !/\.(jpe?g|png|webp)(\?|$)/i.test(rawUrl)) continue;
    const safeUrl = sanitizeNewsImageUrl(rawUrl, baseUrl);
    if (safeUrl) return safeUrl;
  }
  const thumbs = itemXml.match(/<media:thumbnail\b[^>]*>/gi) || [];
  for (const tag of thumbs) {
    const width = Number(extractXmlAttr(tag, "width")) || 0;
    if (width > 0 && width < 200) continue;
    const rawUrl = extractXmlAttr(tag, "url");
    const safeUrl = sanitizeNewsImageUrl(rawUrl, baseUrl);
    if (safeUrl) return safeUrl;
  }
  const rawHtml = `${extractXmlTagRaw(itemXml, "content:encoded")} ${extractXmlTagRaw(itemXml, "description")}`;
  const imgTags = rawHtml.match(/<img\b[^>]*>/gi) || [];
  for (const img of imgTags) {
    const alt = extractXmlAttr(img, "alt");
    if (/advert|sponsor|promo|badge|logo|icon|google\s*news/i.test(alt)) continue;
    const height = Number(extractXmlAttr(img, "height")) || 0;
    const width = Number(extractXmlAttr(img, "width")) || 0;
    if (height > 0 && height < 120 || width > 0 && width < 180) continue;
    const src = extractXmlAttr(img, "src") || extractXmlAttr(img, "data-src");
    const safeUrl = sanitizeNewsImageUrl(src, baseUrl);
    if (safeUrl) return safeUrl;
  }
  return null;
}
async function fetchArticleOgImage(articleUrl) {
  const check = validatePublicNewsUrl(articleUrl);
  if (!check.ok) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(check.url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml"
      }
    });
    if (!res.ok) return null;
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    if (!ct.includes("html") && !ct.includes("xml")) return null;
    const fullText = await res.text();
    const head = fullText.slice(0, 16e4);
    const baseUrl = res.url || check.url;
    const extractMeta = (attr, key) => {
      const reA = new RegExp(
        `<meta[^>]+${attr}=["']${key}["'][^>]+content=["']([^"']+)["'][^>]*>`,
        "i"
      );
      const reB = new RegExp(
        `<meta[^>]+content=["']([^"']+)["'][^>]+${attr}=["']${key}["'][^>]*>`,
        "i"
      );
      return (head.match(reA)?.[1] || head.match(reB)?.[1] || "").trim();
    };
    const candidates = [
      extractMeta("property", "og:image:secure_url"),
      extractMeta("property", "og:image"),
      extractMeta("name", "twitter:image"),
      extractMeta("name", "twitter:image:src"),
      extractMeta("property", "twitter:image"),
      head.match(/<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i)?.[1] || ""
    ];
    for (const raw of candidates) {
      const safe = sanitizeNewsImageUrl(raw, baseUrl);
      if (safe) return safe;
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
function parseRssOrAtom(xmlText, feedUrl, sourceName, sourceHost) {
  const out = [];
  const rssItems = xmlText.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  for (const item of rssItems.slice(0, 15)) {
    const rawTitle = extractXmlTagRaw(item, "title");
    const title = cleanArticleText(rawTitle, sourceName, sourceHost, false);
    let link = decodeHtmlEntities(extractXmlTagRaw(item, "link"));
    if (!link) {
      const guid = decodeHtmlEntities(extractXmlTagRaw(item, "guid"));
      if (guid.startsWith("http")) link = guid;
    }
    const rawDate = decodeHtmlEntities(
      extractXmlTagRaw(item, "pubDate") || extractXmlTagRaw(item, "dc:date") || extractXmlTagRaw(item, "published")
    );
    const rawDesc = extractXmlTagRaw(item, "description");
    const rawEncoded = extractXmlTagRaw(item, "content:encoded");
    const rawFull = rawEncoded.length > rawDesc.length ? rawEncoded : rawDesc;
    const body = cleanArticleText(rawFull, sourceName, sourceHost, true).slice(0, 3e3);
    const summary = cleanArticleText(rawDesc || rawEncoded, sourceName, sourceHost, false).slice(0, 260);
    const imageUrl = extractBestRssImage(item, link || feedUrl);
    const parsedMs = rawDate ? Date.parse(rawDate) : NaN;
    const validDate = !Number.isNaN(parsedMs);
    out.push({
      title,
      link: link || feedUrl,
      summary,
      body: body || summary,
      imageUrl,
      publishedAt: validDate ? new Date(parsedMs).toISOString() : (/* @__PURE__ */ new Date()).toISOString(),
      validDate
    });
  }
  if (out.length === 0) {
    const atomEntries = xmlText.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];
    for (const entry of atomEntries.slice(0, 15)) {
      const rawTitle = extractXmlTagRaw(entry, "title");
      const title = cleanArticleText(rawTitle, sourceName, sourceHost, false);
      const linkMatch = entry.match(/<link[^>]+href=["']([^"']+)["'][^>]*>/i);
      const link = linkMatch ? linkMatch[1].trim() : feedUrl;
      const rawDate = decodeHtmlEntities(
        extractXmlTagRaw(entry, "published") || extractXmlTagRaw(entry, "updated")
      );
      const rawSummary = extractXmlTagRaw(entry, "summary");
      const rawContent = extractXmlTagRaw(entry, "content");
      const rawFull = rawContent.length > rawSummary.length ? rawContent : rawSummary;
      const body = cleanArticleText(rawFull, sourceName, sourceHost, true).slice(0, 3e3);
      const summary = cleanArticleText(rawSummary || rawContent, sourceName, sourceHost, false).slice(0, 260);
      const imageUrl = extractBestRssImage(entry, link || feedUrl);
      const parsedMs = rawDate ? Date.parse(rawDate) : NaN;
      const validDate = !Number.isNaN(parsedMs);
      out.push({
        title,
        link,
        summary,
        body: body || summary,
        imageUrl,
        publishedAt: validDate ? new Date(parsedMs).toISOString() : (/* @__PURE__ */ new Date()).toISOString(),
        validDate
      });
    }
  }
  return out;
}
async function fetchTextSafe(targetUrl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(targetUrl, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, text/html"
      }
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text: text.slice(0, 4e5), finalUrl: res.url || targetUrl };
  } catch {
    return { ok: false, status: 0, text: "", finalUrl: targetUrl };
  } finally {
    clearTimeout(timer);
  }
}
async function fetchFeedFromSource(source) {
  const host = normalizeRootHost(source.url);
  const first = await fetchTextSafe(source.url);
  if (!first.ok) {
    return {
      ok: false,
      message: first.status === 0 ? "Could not reach news channel (network/timeout)." : first.status === 403 ? "Channel blocked automated server fetch (HTTP 403)." : `Channel returned HTTP ${first.status}.`,
      items: []
    };
  }
  let xml = first.text;
  let feedUrl = first.finalUrl;
  if (!/<(rss|feed|RDF)\b/i.test(xml)) {
    const altMatch = xml.match(
      /<link[^>]+rel=["'][^"']*alternate[^"']*["'][^>]+type=["']application\/(rss|atom)\+xml["'][^>]+href=["']([^"']+)["']/i
    ) || xml.match(
      /<link[^>]+type=["']application\/(rss|atom)\+xml["'][^>]+href=["']([^"']+)["']/i
    );
    const candidates = [];
    if (altMatch && altMatch[2]) {
      try {
        candidates.push(new URL(altMatch[2], source.url).toString());
      } catch {
      }
    }
    try {
      const origin = new URL(source.url).origin;
      candidates.push(
        `${origin}/feed`,
        `${origin}/rss.xml`,
        `${origin}/rss/rss.xml`,
        `${origin}/rss`
      );
    } catch {
    }
    for (const candidate of candidates) {
      const check = validatePublicNewsUrl(candidate);
      if (!check.ok) continue;
      const feedRes = await fetchTextSafe(check.url);
      if (feedRes.ok && /<(rss|feed|RDF)\b/i.test(feedRes.text)) {
        xml = feedRes.text;
        feedUrl = feedRes.finalUrl;
        break;
      }
    }
  }
  if (!/<(rss|feed|RDF)\b/i.test(xml)) {
    return {
      ok: false,
      message: "Site reachable, but publishes no readable public RSS/Atom feed.",
      items: []
    };
  }
  const parsed = parseRssOrAtom(xml, feedUrl, source.name, host);
  if (parsed.length === 0) {
    return {
      ok: false,
      message: "Feed parsed cleanly but contained zero articles.",
      items: []
    };
  }
  return {
    ok: true,
    message: `Fetched ${parsed.length} items from feed.`,
    items: parsed
  };
}
async function collectApprovedNews(force = false) {
  let rawState = await readExtJson(EXT_KEYS.news, DEFAULT_NEWS_STATE);
  rawState = await ensureNewsSeeded(rawState);
  const lifecycle = runNewsLifecycle(rawState);
  let state = lifecycle.state;
  const activeSources = state.sources.filter((s) => s.is_active);
  if (activeSources.length === 0) {
    if (lifecycle.changed) await writeExtJson(EXT_KEYS.news, state);
    return { state, collected: 0, published: 0, pending: 0 };
  }
  const hasUncheckedActiveSource = activeSources.some((s) => s.last_checked_at === null);
  if (!force && !hasUncheckedActiveSource && state.lastCollectedAt) {
    const ageMs = Date.now() - Date.parse(state.lastCollectedAt);
    if (!Number.isNaN(ageMs) && ageMs < 15 * 60 * 1e3) {
      if (lifecycle.changed) await writeExtJson(EXT_KEYS.news, state);
      return { state, collected: 0, published: 0, pending: 0 };
    }
  }
  const existingLinks = new Set(state.articles.map((a) => a.link.toLowerCase()));
  const expiredLinks = new Set(state.expiredKeys || []);
  let newlyCollected = 0;
  let newlyPublished = 0;
  let newlyPending = 0;
  const expiryHours = Math.min(24, Math.max(1, Number(state.config.expiry_hours) || DEFAULT_NEWS_EXPIRY_HOURS));
  const expiryMs = expiryHours * 60 * 60 * 1e3;
  const updatedSources = [...state.sources];
  const newArticles = [];
  const activeIndices = updatedSources.map((src, idx) => ({ src, idx })).filter(({ src }) => src.is_active);
  const BATCH_SIZE = 5;
  for (let b = 0; b < activeIndices.length; b += BATCH_SIZE) {
    const batch = activeIndices.slice(b, b + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async ({ src, idx }) => {
        const srcCheck = validatePublicNewsUrl(src.url);
        if (!srcCheck.ok) {
          return {
            idx,
            src,
            srcCheck,
            res: {
              ok: false,
              message: srcCheck.error,
              items: []
            }
          };
        }
        const res = await fetchFeedFromSource(src);
        return { idx, src, srcCheck, res };
      })
    );
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    for (const { idx, src, srcCheck, res } of results) {
      updatedSources[idx] = {
        ...src,
        last_checked_at: nowIso,
        last_status: res.ok ? "ok" : "error",
        last_message: res.message
      };
      if (!res.ok || !srcCheck.ok) continue;
      for (const item of res.items) {
        const linkCheck = validatePublicNewsUrl(item.link);
        if (!linkCheck.ok) continue;
        const lowerUrl = linkCheck.url.toLowerCase();
        if (existingLinks.has(lowerUrl) || expiredLinks.has(lowerUrl)) continue;
        if (!item.title || item.title.length < 8) continue;
        const pubMs = Date.parse(item.publishedAt);
        if (item.validDate && !Number.isNaN(pubMs)) {
          const ageMs = nowMs - pubMs;
          if (ageMs >= expiryMs) {
            continue;
          }
        }
        existingLinks.add(lowerUrl);
        const srcHost = srcCheck.host.replace(/^www\./, "");
        const itemHost = linkCheck.host.replace(/^www\./, "");
        const hostMatches = itemHost === srcHost || itemHost.endsWith(`.${srcHost}`) || srcHost.endsWith(`.${itemHost}`);
        const reliable = Boolean(hostMatches && item.validDate && item.title.length >= 10);
        const shouldAutoPublish = Boolean(
          src.trusted && state.config.auto_publish_verified && reliable
        );
        const baseAnchorMs = item.validDate && !Number.isNaN(pubMs) ? Math.min(pubMs, nowMs) : nowMs;
        const expiresAtIso = new Date(baseAnchorMs + expiryMs).toISOString();
        const article = {
          id: `news-${crypto4.randomUUID().slice(0, 10)}`,
          source_id: src.id,
          source_name: src.name,
          source_url: src.url,
          title: item.title.slice(0, 220),
          link: linkCheck.url,
          summary: item.summary,
          body: item.body || item.summary,
          image_url: item.imageUrl || null,
          image_alt: item.title.slice(0, 140),
          image_checked_at: item.imageUrl ? nowIso : null,
          source_credit: extractSourceCredit(src.name, src.url),
          published_at: item.publishedAt,
          collected_at: nowIso,
          verified: reliable,
          verification_note: reliable ? `Verified domain (${itemHost}) & publication timestamp` : !hostMatches ? `External link domain (${itemHost}) requires manual Admin verification` : "Missing verified publication date \u2014 held for Admin verification",
          status: shouldAutoPublish ? "published" : "pending",
          archived_at: null,
          expires_at: expiresAtIso
        };
        newArticles.push(article);
        newlyCollected++;
        if (article.status === "published") newlyPublished++;
        else newlyPending++;
      }
    }
  }
  const needingImages = newArticles.filter((a) => !a.image_url && a.link).slice(0, 12);
  if (needingImages.length > 0) {
    const checkedIso = (/* @__PURE__ */ new Date()).toISOString();
    await Promise.all(
      needingImages.map(async (article) => {
        const ogImg = await fetchArticleOgImage(article.link);
        article.image_url = ogImg;
        article.image_checked_at = checkedIso;
      })
    );
  }
  state = {
    ...state,
    sources: updatedSources,
    articles: [...newArticles, ...state.articles].slice(0, 150),
    lastCollectedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  const postLifecycle = runNewsLifecycle(state).state;
  await writeExtJson(EXT_KEYS.news, postLifecycle);
  return {
    state: postLifecycle,
    collected: newlyCollected,
    published: newlyPublished,
    pending: newlyPending
  };
}
function toPublicNewsArticle(a) {
  return {
    id: a.id,
    title: a.title,
    summary: a.summary || "",
    body: a.body || a.summary || "",
    image_url: sanitizeNewsImageUrl(a.image_url, a.link) || null,
    image_alt: a.image_alt || a.title,
    source_credit: cleanSourceCreditLabel(a.source_credit, a.source_name, a.source_url),
    published_at: a.published_at,
    expires_at: a.expires_at
  };
}
var NEWS_PUBLIC_CACHE_TTL_MS = 6e4;
var newsPublicCache = null;
var newsBackgroundRefreshRunning = false;
function buildPublicNewsPayload(state, enabled) {
  const now = Date.now();
  const expiryHours = Math.min(
    24,
    Math.max(1, Number(state.config?.expiry_hours) || DEFAULT_NEWS_EXPIRY_HOURS)
  );
  const latest = (state.articles || []).filter((a) => a.status === "published" && Date.parse(a.expires_at) > now).sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at)).map(toPublicNewsArticle);
  return {
    enabled,
    latest,
    expiryHours,
    lastUpdatedAt: state.lastCollectedAt || null
  };
}
function scheduleNewsBackgroundRefresh(enabled) {
  if (newsBackgroundRefreshRunning) return;
  newsBackgroundRefreshRunning = true;
  void (async () => {
    try {
      let state = await readExtJson(EXT_KEYS.news, DEFAULT_NEWS_STATE);
      state = await ensureNewsSeeded(state);
      if (enabled && state.config?.auto_collect && state.sources?.some((s) => s.is_active)) {
        const res = await collectApprovedNews(false);
        state = res.state;
      } else {
        const lifecycle = runNewsLifecycle(state);
        state = lifecycle.state;
        if (lifecycle.changed) {
          await writeExtJson(EXT_KEYS.news, state);
        }
      }
      const now = Date.now();
      const retryCutoffMs = now - 6 * 60 * 60 * 1e3;
      const backfillTargets = (state.articles || []).filter(
        (a) => a.status === "published" && Date.parse(a.expires_at) > now && !a.image_url && a.link && (!a.image_checked_at || Date.parse(a.image_checked_at) < retryCutoffMs)
      ).slice(0, 12);
      if (backfillTargets.length > 0) {
        const checkedIso = (/* @__PURE__ */ new Date()).toISOString();
        await Promise.all(
          backfillTargets.map(async (article) => {
            const img = await fetchArticleOgImage(article.link);
            article.image_checked_at = checkedIso;
            if (img) {
              article.image_url = img;
              article.image_alt = article.title.slice(0, 140);
            }
          })
        );
        await writeExtJson(EXT_KEYS.news, state);
      }
      newsPublicCache = {
        payload: buildPublicNewsPayload(state, enabled),
        cachedAt: Date.now()
      };
    } catch {
    } finally {
      newsBackgroundRefreshRunning = false;
    }
  })();
}
async function getPublicDailyNews() {
  const now = Date.now();
  if (newsPublicCache && now - newsPublicCache.cachedAt < NEWS_PUBLIC_CACHE_TTL_MS) {
    return newsPublicCache.payload;
  }
  const flags = await getFeatureFlags();
  let state = await readExtJson(EXT_KEYS.news, DEFAULT_NEWS_STATE);
  state = await ensureNewsSeeded(state);
  const lifecycle = runNewsLifecycle(state);
  state = lifecycle.state;
  if (lifecycle.changed) {
    void writeExtJson(EXT_KEYS.news, state).catch(() => {
    });
  }
  const payload = buildPublicNewsPayload(state, flags.daily_news_enabled);
  if (payload.latest.length === 0 && flags.daily_news_enabled && state.config?.auto_collect && state.sources?.some((s) => s.is_active)) {
    const res = await collectApprovedNews(false);
    const freshPayload = buildPublicNewsPayload(res.state, flags.daily_news_enabled);
    newsPublicCache = { payload: freshPayload, cachedAt: Date.now() };
    scheduleNewsBackgroundRefresh(flags.daily_news_enabled);
    return freshPayload;
  }
  newsPublicCache = { payload, cachedAt: Date.now() };
  scheduleNewsBackgroundRefresh(flags.daily_news_enabled);
  return payload;
}
async function getPublishedNewsArticleById(articleId) {
  const cleanId = String(articleId || "").trim();
  if (!cleanId || cleanId.length > 100) return null;
  let state = await readExtJson(EXT_KEYS.news, DEFAULT_NEWS_STATE);
  state = await ensureNewsSeeded(state);
  const now = Date.now();
  const target = (state.articles || []).find(
    (a) => a.id === cleanId && a.status === "published" && Date.parse(a.expires_at) > now
  );
  if (!target) return null;
  if (!target.image_url && target.link) {
    const retryCutoffMs = now - 30 * 60 * 1e3;
    if (!target.image_checked_at || Date.parse(target.image_checked_at) < retryCutoffMs) {
      const img = await fetchArticleOgImage(target.link);
      target.image_checked_at = (/* @__PURE__ */ new Date()).toISOString();
      if (img) {
        target.image_url = img;
        target.image_alt = target.title.slice(0, 140);
      }
      await writeExtJson(EXT_KEYS.news, state);
    }
  }
  return toPublicNewsArticle(target);
}
async function createManualNewsArticle(input) {
  const title = String(input.title || "").replace(/\s+/g, " ").trim().slice(0, 220);
  const summary = String(input.summary || "").replace(/\s+/g, " ").trim().slice(0, 400);
  const body = String(input.body || summary).trim().slice(0, 5e3);
  if (title.length < 5) throw new Error("Headline must be at least 5 characters.");
  if (!summary && !body) throw new Error("Please provide a short summary or article body.");
  let safeImageUrl = null;
  if (input.image_url && input.image_url.trim()) {
    safeImageUrl = sanitizeNewsImageUrl(input.image_url.trim());
    if (!safeImageUrl) {
      throw new Error("Please provide a valid public HTTPS news image URL (not a logo or banner).");
    }
  }
  let safeSourceUrl = "https://genie-bazar-bd.vercel.app";
  if (input.source_url && input.source_url.trim()) {
    const check = validatePublicNewsUrl(input.source_url.trim());
    if (!check.ok) throw new Error(check.error);
    safeSourceUrl = check.url;
  }
  let state = await readExtJson(EXT_KEYS.news, DEFAULT_NEWS_STATE);
  state = await ensureNewsSeeded(state);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiryHours = Math.min(24, Math.max(1, Number(state.config?.expiry_hours) || DEFAULT_NEWS_EXPIRY_HOURS));
  const id = `news-${crypto4.randomUUID().slice(0, 10)}`;
  const article = {
    id,
    source_id: "manual-editorial",
    source_name: (input.source_credit || "GENIE News Desk").trim().slice(0, 80),
    source_url: safeSourceUrl,
    title,
    link: safeSourceUrl,
    summary: summary || body.slice(0, 260),
    body: body || summary,
    image_url: safeImageUrl,
    image_alt: title.slice(0, 140),
    image_checked_at: nowIso,
    source_credit: (input.source_credit || "GENIE News Desk").trim().slice(0, 60),
    published_at: nowIso,
    collected_at: nowIso,
    verified: true,
    verification_note: "Manually published by Admin",
    status: "published",
    archived_at: null,
    expires_at: new Date(nowMs + expiryHours * 60 * 60 * 1e3).toISOString()
  };
  const nextState = {
    ...state,
    articles: [article, ...state.articles || []].slice(0, 150)
  };
  await writeExtJson(EXT_KEYS.news, nextState);
  return article;
}
async function addNewsSource(name, url, trusted) {
  const check = validatePublicNewsUrl(url);
  if (!check.ok) throw new Error(check.error);
  let state = await readExtJson(EXT_KEYS.news, DEFAULT_NEWS_STATE);
  state = await ensureNewsSeeded(state);
  const cleanName = name.trim() || check.host.replace(/^www\./, "");
  const src = {
    id: `src-${crypto4.randomUUID().slice(0, 8)}`,
    name: cleanName.slice(0, 80),
    url: check.url,
    trusted,
    is_active: true,
    last_checked_at: null,
    last_status: "pending",
    last_message: "Added \u2014 click Collect & Verify News Now to fetch articles.",
    created_at: (/* @__PURE__ */ new Date()).toISOString()
  };
  const next = {
    ...state,
    config: { ...DEFAULT_NEWS_STATE.config, ...state.config || {} },
    sources: [src, ...state.sources || []],
    articles: state.articles || []
  };
  await writeExtJson(EXT_KEYS.news, next);
  return next.sources;
}
async function toggleNewsSource(id, patch) {
  let state = await readExtJson(EXT_KEYS.news, DEFAULT_NEWS_STATE);
  state = await ensureNewsSeeded(state);
  const sources = (state.sources || []).map(
    (s) => s.id === id ? {
      ...s,
      trusted: patch.trusted !== void 0 ? patch.trusted : s.trusted,
      is_active: patch.is_active !== void 0 ? patch.is_active : s.is_active
    } : s
  );
  await writeExtJson(EXT_KEYS.news, { ...state, sources });
  return sources;
}
async function deleteNewsSource(id) {
  let state = await readExtJson(EXT_KEYS.news, DEFAULT_NEWS_STATE);
  state = await ensureNewsSeeded(state);
  const sources = (state.sources || []).filter((s) => s.id !== id);
  const articles = (state.articles || []).filter((a) => a.source_id !== id);
  await writeExtJson(EXT_KEYS.news, { ...state, sources, articles });
  return sources;
}
async function updateNewsConfig(patch) {
  let state = await readExtJson(EXT_KEYS.news, DEFAULT_NEWS_STATE);
  state = await ensureNewsSeeded(state);
  const nextHours = patch.expiry_hours !== void 0 ? Math.min(24, Math.max(1, Math.round(Number(patch.expiry_hours) || DEFAULT_NEWS_EXPIRY_HOURS))) : state.config?.expiry_hours ?? DEFAULT_NEWS_EXPIRY_HOURS;
  const config = {
    auto_collect: patch.auto_collect !== void 0 ? Boolean(patch.auto_collect) : state.config?.auto_collect ?? true,
    auto_publish_verified: patch.auto_publish_verified !== void 0 ? Boolean(patch.auto_publish_verified) : state.config?.auto_publish_verified ?? true,
    expiry_hours: nextHours,
    archive_retention_days: 0
  };
  const expiryMs = nextHours * 60 * 60 * 1e3;
  const nowMs = Date.now();
  const adjustedArticles = (state.articles || []).map((a) => {
    const pubMs = Date.parse(a.published_at);
    const colMs = Date.parse(a.collected_at);
    const anchor = !Number.isNaN(pubMs) ? Math.min(pubMs, nowMs) : !Number.isNaN(colMs) ? colMs : nowMs;
    return {
      ...a,
      expires_at: new Date(anchor + expiryMs).toISOString()
    };
  });
  const postLifecycle = runNewsLifecycle({ ...state, config, articles: adjustedArticles }).state;
  await writeExtJson(EXT_KEYS.news, postLifecycle);
  return config;
}
async function updateNewsArticleStatus(id, action) {
  let state = await readExtJson(EXT_KEYS.news, DEFAULT_NEWS_STATE);
  state = await ensureNewsSeeded(state);
  const expiryMs = Math.min(24, Math.max(1, Number(state.config?.expiry_hours) || DEFAULT_NEWS_EXPIRY_HOURS)) * 60 * 60 * 1e3;
  let articles = state.articles || [];
  const expiredKeys = new Set(state.expiredKeys || []);
  if (action === "delete" || action === "archive") {
    const target = articles.find((a) => a.id === id);
    if (target?.link) expiredKeys.add(target.link.toLowerCase());
    articles = articles.filter((a) => a.id !== id);
  } else if (action === "publish") {
    const nowMs = Date.now();
    articles = articles.map((a) => {
      if (a.id !== id) return a;
      const pubMs = Date.parse(a.published_at);
      const anchor = !Number.isNaN(pubMs) ? Math.min(pubMs, nowMs) : nowMs;
      return {
        ...a,
        status: "published",
        verified: true,
        archived_at: null,
        expires_at: new Date(Math.max(nowMs + 30 * 60 * 1e3, anchor + expiryMs)).toISOString()
      };
    });
  }
  await writeExtJson(EXT_KEYS.news, {
    ...state,
    articles,
    expiredKeys: Array.from(expiredKeys).slice(-600)
  });
  return articles;
}
async function getAdminCommunityOverview() {
  const flags = await getFeatureFlags();
  const quiz = await getDailyQuizPublic(false);
  const puzzle = await getDailyPuzzlePublic();
  let newsState = await readExtJson(EXT_KEYS.news, DEFAULT_NEWS_STATE);
  newsState = await ensureNewsSeeded(newsState);
  const lifecycle = runNewsLifecycle(newsState);
  newsState = lifecycle.state;
  if (lifecycle.changed) {
    await writeExtJson(EXT_KEYS.news, newsState);
  }
  const articles = newsState.articles || [];
  return {
    flags,
    quiz,
    puzzle,
    news: {
      config: { ...DEFAULT_NEWS_STATE.config, ...newsState.config || {} },
      sources: newsState.sources || [],
      pending: articles.filter((a) => a.status === "pending"),
      latest: articles.filter((a) => a.status === "published"),
      archived: [],
      lastCollectedAt: newsState.lastCollectedAt || null
    }
  };
}

// server/customerStore.ts
import crypto5 from "crypto";

// server/emailService.ts
function escapeHtml(raw) {
  return String(raw || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function sanitizeAbsoluteUrl(raw, appUrl) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    const base = appUrl.replace(/\/+$/, "");
    return base ? `${base}${trimmed}` : "";
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    return "";
  }
  return "";
}
function resolveAppUrl(reqOriginHeader) {
  const envUrl = (process.env.APP_URL || "").trim().replace(/\/+$/, "");
  if (envUrl) return envUrl;
  const headerUrl = (reqOriginHeader || "").trim().replace(/\/+$/, "");
  if (headerUrl && (headerUrl.startsWith("https://") || headerUrl.startsWith("http://"))) {
    return headerUrl;
  }
  return "http://localhost:3000";
}
function getEmailServiceStatus() {
  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  const brevoKey = (process.env.BREVO_API_KEY || "").trim();
  const fromEmail = (process.env.RESEND_FROM_EMAIL || process.env.BREVO_FROM_EMAIL || process.env.BREVO_SENDER_EMAIL || process.env.EMAIL_FROM || process.env.ADMIN_EMAIL || "onboarding@resend.dev").trim();
  if (resendKey) {
    return {
      configured: true,
      provider: "resend",
      fromEmail
    };
  }
  if (brevoKey) {
    return {
      configured: true,
      provider: "brevo",
      fromEmail
    };
  }
  return {
    configured: false,
    provider: "supabase-auth-only",
    fromEmail: ""
  };
}
async function sendTransactionalEmail(input) {
  const status = getEmailServiceStatus();
  const fromName = (process.env.EMAIL_FROM_NAME || "GENIE BAZAR").trim() || "GENIE BAZAR";
  if (status.provider === "resend") {
    const apiKey = (process.env.RESEND_API_KEY || "").trim();
    const fromHeader = status.fromEmail.includes("<") ? status.fromEmail : `${fromName} <${status.fromEmail}>`;
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: fromHeader,
          to: [input.to],
          subject: input.subject,
          html: input.html,
          text: input.text,
          ...input.replyTo ? { reply_to: input.replyTo } : {}
        })
      });
      if (!res.ok) {
        const errBody = await res.text();
        return {
          ok: false,
          provider: "resend",
          error: `Resend HTTP ${res.status}: ${errBody.slice(0, 200)}`
        };
      }
      return { ok: true, provider: "resend" };
    } catch (err) {
      return {
        ok: false,
        provider: "resend",
        error: err instanceof Error ? err.message : "Resend network error"
      };
    }
  }
  if (status.provider === "brevo") {
    const apiKey = (process.env.BREVO_API_KEY || "").trim();
    const senderEmail = status.fromEmail.replace(/^.*<([^>]+)>.*$/, "$1").trim();
    if (!senderEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail)) {
      return {
        ok: false,
        provider: "brevo",
        error: "BREVO_FROM_EMAIL / EMAIL_FROM must be a valid verified sender email."
      };
    }
    try {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify({
          sender: { name: fromName, email: senderEmail },
          to: [{ email: input.to, name: input.toName || input.to }],
          subject: input.subject,
          htmlContent: input.html,
          textContent: input.text,
          ...input.replyTo ? { replyTo: { email: input.replyTo } } : {}
        })
      });
      if (!res.ok) {
        const errBody = await res.text();
        return {
          ok: false,
          provider: "brevo",
          error: `Brevo HTTP ${res.status}: ${errBody.slice(0, 200)}`
        };
      }
      return { ok: true, provider: "brevo" };
    } catch (err) {
      return {
        ok: false,
        provider: "brevo",
        error: err instanceof Error ? err.message : "Brevo network error"
      };
    }
  }
  return {
    ok: false,
    provider: "none",
    error: "No email delivery provider API key (RESEND_API_KEY or BREVO_API_KEY) is configured."
  };
}
async function sendCustomerVerificationEmail(input) {
  const safeName = escapeHtml(input.fullName || "Customer");
  const safeSite = escapeHtml(input.siteName || "GENIE BAZAR");
  const safeUrl = sanitizeAbsoluteUrl(input.verifyUrl, input.verifyUrl);
  const html = `
  <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; background:#f4f8f4; padding:28px 16px; color:#003B24;">
    <div style="max-width:560px; margin:0 auto; background:#ffffff; border:1px solid #d5e6d8; border-radius:16px; overflow:hidden;">
      <div style="background:#003B24; padding:22px 24px; color:#ffffff;">
        <h1 style="margin:0; font-size:20px; font-weight:700; letter-spacing:0.3px;">${safeSite}</h1>
        <p style="margin:6px 0 0; font-size:13px; color:#EAF7E8;">Verify Your Customer Email</p>
      </div>
      <div style="padding:24px; font-size:14px; line-height:1.65; color:#003B24;">
        <p style="margin-top:0;">Assalamu Alaikum / Hello <strong>${safeName}</strong>,</p>
        <p>Thank you for creating a customer account at <strong>${safeSite}</strong>. Please click the button below to verify your email address and activate your account.</p>
        <p style="background:#EAF7E8; border-left:4px solid #008A2E; padding:12px 14px; border-radius:8px; font-size:13px;">
          Once verified, your account will automatically receive new product launch &amp; offer email updates. You can unsubscribe anytime with one click.
        </p>
        <div style="text-align:center; margin:24px 0;">
          <a href="${escapeHtml(safeUrl)}" style="display:inline-block; background:#008A2E; color:#ffffff; text-decoration:none; font-weight:700; padding:12px 26px; border-radius:10px; font-size:14px;">
            Verify Email &amp; Activate Account
          </a>
        </div>
        <p style="font-size:12px; color:#4b6b5d; word-break:break-all;">
          If the button does not work, copy and paste this link into your browser:<br />
          <a href="${escapeHtml(safeUrl)}" style="color:#008A2E;">${escapeHtml(safeUrl)}</a>
        </p>
      </div>
    </div>
  </div>`;
  const text = `Hello ${input.fullName || "Customer"},

Please verify your email to activate your ${input.siteName || "GENIE BAZAR"} customer account and newsletter updates:
${safeUrl}
`;
  return sendTransactionalEmail({
    to: input.email,
    toName: input.fullName,
    subject: `Verify your ${input.siteName || "GENIE BAZAR"} account`,
    html,
    text
  });
}
async function sendCustomerPasswordResetEmail(input) {
  const safeName = escapeHtml(input.fullName || "Customer");
  const safeSite = escapeHtml(input.siteName || "GENIE BAZAR");
  const safeUrl = sanitizeAbsoluteUrl(input.resetUrl, input.resetUrl);
  const html = `
  <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; background:#f4f8f4; padding:28px 16px; color:#003B24;">
    <div style="max-width:560px; margin:0 auto; background:#ffffff; border:1px solid #d5e6d8; border-radius:16px; overflow:hidden;">
      <div style="background:#003B24; padding:22px 24px; color:#ffffff;">
        <h1 style="margin:0; font-size:20px; font-weight:700;">${safeSite}</h1>
        <p style="margin:6px 0 0; font-size:13px; color:#FFD43B;">Password Reset Request</p>
      </div>
      <div style="padding:24px; font-size:14px; line-height:1.65;">
        <p style="margin-top:0;">Hello <strong>${safeName}</strong>,</p>
        <p>We received a request to reset your ${safeSite} customer account password. Click below to choose a new password (valid for 30 minutes):</p>
        <div style="text-align:center; margin:24px 0;">
          <a href="${escapeHtml(safeUrl)}" style="display:inline-block; background:#008A2E; color:#ffffff; text-decoration:none; font-weight:700; padding:12px 26px; border-radius:10px; font-size:14px;">
            Reset My Password
          </a>
        </div>
        <p style="font-size:12px; color:#4b6b5d;">If you did not request this, you can safely ignore this email.</p>
      </div>
    </div>
  </div>`;
  const text = `Hello ${input.fullName || "Customer"},

Reset your ${input.siteName || "GENIE BAZAR"} password using this link:
${safeUrl}
`;
  return sendTransactionalEmail({
    to: input.email,
    toName: input.fullName,
    subject: `Reset your ${input.siteName || "GENIE BAZAR"} password`,
    html,
    text
  });
}
async function sendProductLaunchEmail(input) {
  const safeSite = escapeHtml(input.siteName || "GENIE BAZAR");
  const safeProductName = escapeHtml(input.product.name);
  const safeDescription = escapeHtml(
    input.product.description || "Explore this newly arrived product at GENIE BAZAR."
  );
  const currency = escapeHtml(input.currencySymbol || "\u09F3");
  const base = input.appUrl.replace(/\/+$/, "");
  const viewProductUrl = `${base}/p/${encodeURIComponent(String(input.product.id))}`;
  const unsubscribeUrl = `${base}/?view=unsubscribe&token=${encodeURIComponent(
    input.unsubscribeToken
  )}`;
  const rawImage = Array.isArray(input.product.images) ? input.product.images[0] || "" : "";
  const imageUrl = sanitizeAbsoluteUrl(rawImage, base);
  const hasOffer = input.product.compare_at_price !== null && Number(input.product.compare_at_price) > Number(input.product.price);
  const sellingPriceFormatted = `${currency}${Number(input.product.price).toLocaleString("en-US")}`;
  const originalPriceFormatted = hasOffer ? `${currency}${Number(input.product.compare_at_price).toLocaleString("en-US")}` : "";
  const html = `
  <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; background:#f4f8f4; padding:28px 16px; color:#003B24;">
    <div style="max-width:580px; margin:0 auto; background:#ffffff; border:1px solid #d5e6d8; border-radius:16px; overflow:hidden;">
      <div style="background:#003B24; padding:20px 24px; color:#ffffff; display:flex; align-items:center; justify-content:space-between;">
        <div>
          <h1 style="margin:0; font-size:20px; font-weight:700;">${safeSite}</h1>
          <p style="margin:4px 0 0; font-size:12px; color:#FFD43B; font-weight:600;">NEW PRODUCT ARRIVAL</p>
        </div>
      </div>
      ${imageUrl ? `<div style="background:#EAF7E8; text-align:center; padding:16px;">
              <img src="${escapeHtml(imageUrl)}" alt="${safeProductName}" style="max-width:100%; max-height:300px; border-radius:12px; object-fit:cover;" />
             </div>` : ""}
      <div style="padding:24px; font-size:14px; line-height:1.65; color:#003B24;">
        <h2 style="margin:0 0 10px; font-size:20px; font-weight:700; color:#003B24;">${safeProductName}</h2>
        <div style="margin:12px 0 16px; padding:12px 14px; background:#EAF7E8; border-radius:10px;">
          ${hasOffer ? `<span style="font-size:12px; font-weight:700; color:#008A2E; text-transform:uppercase; display:block;">Offer Price</span>
                 <span style="font-size:22px; font-weight:800; color:#003B24;">${sellingPriceFormatted}</span>
                 <span style="font-size:14px; color:#6b7d73; text-decoration:line-through; margin-left:10px;">${originalPriceFormatted}</span>` : `<span style="font-size:12px; font-weight:700; color:#008A2E; text-transform:uppercase; display:block;">Product Price</span>
                 <span style="font-size:22px; font-weight:800; color:#003B24;">${sellingPriceFormatted}</span>`}
        </div>
        <p style="margin:0 0 22px; color:#2b4a3b;">${safeDescription}</p>
        <div style="text-align:center; margin:24px 0;">
          <a href="${escapeHtml(viewProductUrl)}" style="display:inline-block; background:#008A2E; color:#ffffff; text-decoration:none; font-weight:700; padding:13px 28px; border-radius:10px; font-size:14px;">
            View Product
          </a>
        </div>
        <hr style="border:none; border-top:1px solid #e3ece4; margin:24px 0 16px;" />
        <p style="margin:0; font-size:11px; color:#5e786c; text-align:center;">
          You are receiving this email because you verified your ${safeSite} customer account.<br />
          Don&apos;t want product update emails anymore?
          <a href="${escapeHtml(unsubscribeUrl)}" style="color:#008A2E; font-weight:600;">Unsubscribe here</a>.
        </p>
      </div>
    </div>
  </div>`;
  const text = `${input.siteName} \u2014 New Product: ${input.product.name}
Price: ${hasOffer ? `${sellingPriceFormatted} (Was ${originalPriceFormatted})` : sellingPriceFormatted}

${input.product.description || ""}

View Product: ${viewProductUrl}

Unsubscribe: ${unsubscribeUrl}
`;
  return sendTransactionalEmail({
    to: input.subscriberEmail,
    toName: input.subscriberName,
    subject: `New Arrival: ${input.product.name} \u2014 ${input.siteName}`,
    html,
    text
  });
}

// server/customerStore.ts
var CUSTOMER_COOKIE_NAME = "gb_customer_session";
var CUSTOMER_SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1e3;
var VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1e3;
var RESET_TOKEN_TTL_MS = 30 * 60 * 1e3;
var RUNTIME_CUSTOMER_SECRET = crypto5.randomBytes(32).toString("hex");
var FALLBACK_KEYS = {
  customers: "_gb_reg_customers_v1",
  subscribers: "_gb_newsletter_subs_v1",
  emailLogs: "_gb_product_email_logs_v1"
};
function getCustomerSessionSecret() {
  const explicit = process.env.SESSION_SECRET?.trim();
  if (explicit) return explicit;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (serviceKey) {
    return crypto5.createHmac("sha256", "genie-bazar-customer-session-v1").update(serviceKey).digest("hex");
  }
  return RUNTIME_CUSTOMER_SECRET;
}
function sha256Hex(raw) {
  return crypto5.createHash("sha256").update(raw).digest("hex");
}
function randomTokenHex(bytes = 24) {
  return crypto5.randomBytes(bytes).toString("hex");
}
function normalizeEmail(raw) {
  return raw.trim().toLowerCase();
}
function validateEmailAddress(raw) {
  const email = normalizeEmail(raw);
  if (!email || email.length > 180 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return null;
  }
  return email;
}
function validateCustomerPassword(password) {
  if (typeof password !== "string" || password.length < 8) {
    return "Password must be at least 8 characters long.";
  }
  if (password.length > 128) {
    return "Password must be 128 characters or fewer.";
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return "Password must include at least one letter and one number.";
  }
  return null;
}
function signCustomerToken(payload) {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto5.createHmac("sha256", getCustomerSessionSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifyCustomerToken(token) {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto5.createHmac("sha256", getCustomerSessionSecret()).update(encoded).digest("base64url");
  if (!timingSafeTextEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    );
    if (!parsed || typeof parsed.exp !== "number" || parsed.exp < Date.now()) {
      return null;
    }
    if (!parsed.email || typeof parsed.cid !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}
function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}
function isHttpsRequest(req) {
  if (req.secure) return true;
  const proto = String(req.headers["x-forwarded-proto"] || "").toLowerCase();
  if (proto.includes("https")) return true;
  if (process.env.VERCEL) return true;
  const appUrl = String(process.env.APP_URL || "").toLowerCase();
  if (appUrl.startsWith("https://")) return true;
  const origin = String(req.headers.origin || "").toLowerCase();
  return origin.startsWith("https://");
}
function setCustomerSessionCookie(req, res, customer) {
  const token = signCustomerToken({
    cid: customer.id,
    uid: customer.auth_user_id,
    email: customer.email.toLowerCase(),
    exp: Date.now() + CUSTOMER_SESSION_TTL_MS
  });
  const secure = isHttpsRequest(req);
  const maxAgeSec = Math.floor(CUSTOMER_SESSION_TTL_MS / 1e3);
  const attrs = [
    `${CUSTOMER_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    `Max-Age=${maxAgeSec}`,
    "HttpOnly",
    secure ? "SameSite=None" : "SameSite=Lax"
  ];
  if (secure) {
    attrs.push("Secure");
  }
  res.append("Set-Cookie", attrs.join("; "));
}
function clearCustomerSessionCookie(req, res) {
  const secure = isHttpsRequest(req);
  const attrs = [
    `${CUSTOMER_COOKIE_NAME}=`,
    "Path=/",
    "Max-Age=0",
    "HttpOnly",
    secure ? "SameSite=None" : "SameSite=Lax"
  ];
  if (secure) {
    attrs.push("Secure");
  }
  res.append("Set-Cookie", attrs.join("; "));
}
function readCustomerCookieToken(req) {
  const cookies = parseCookies(req.headers.cookie);
  const raw = cookies[CUSTOMER_COOKIE_NAME];
  if (!raw) return null;
  return verifyCustomerToken(raw);
}
function verifyCookieCsrf(req) {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;
  const origin = req.headers.origin;
  if (origin) {
    const allowedOrigins = /* @__PURE__ */ new Set();
    const envAppUrl = String(process.env.APP_URL || "").trim();
    if (envAppUrl) {
      try {
        allowedOrigins.add(new URL(envAppUrl).origin.toLowerCase());
      } catch {
      }
    }
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").trim();
    const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "http").split(",")[0].trim();
    if (host) {
      allowedOrigins.add(`${proto}://${host}`.toLowerCase());
      allowedOrigins.add(`https://${host}`.toLowerCase());
      allowedOrigins.add(`http://${host}`.toLowerCase());
    }
    try {
      const originNormalized = new URL(origin).origin.toLowerCase();
      if (!allowedOrigins.has(originNormalized)) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }
  return req.headers["x-requested-with"] === "XMLHttpRequest";
}
var customerTablesCheckedAt = 0;
var customerTablesAvailable = false;
async function hasNormalizedCustomerTables(force = false) {
  if (!await canUseSupabase() || !hasSupabaseServiceRole()) return false;
  const now = Date.now();
  if (!force && now - customerTablesCheckedAt < 1e4) {
    return customerTablesAvailable;
  }
  customerTablesCheckedAt = now;
  try {
    const admin = getSupabaseAdmin();
    const [r1, r2, r3] = await Promise.all([
      admin.from("registered_customers").select("id").limit(1),
      admin.from("newsletter_subscribers").select("id").limit(1),
      admin.from("product_email_logs").select("id").limit(1)
    ]);
    customerTablesAvailable = !r1.error && !r2.error && !r3.error;
  } catch {
    customerTablesAvailable = false;
  }
  return customerTablesAvailable;
}
async function readSupabaseSettingJson(key, fallback) {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.from("store_settings").select("value").eq("key", key).maybeSingle();
  if (error || !data?.value) return fallback;
  try {
    return JSON.parse(String(data.value));
  } catch {
    return fallback;
  }
}
async function writeSupabaseSettingJson(key, value) {
  const admin = getSupabaseAdmin();
  const { error } = await admin.from("store_settings").upsert(
    {
      key,
      value: JSON.stringify(value),
      updated_at: (/* @__PURE__ */ new Date()).toISOString()
    },
    { onConflict: "key" }
  );
  if (error) {
    throw new Error(error.message || "Unable to persist customer data.");
  }
}
function stripSensitiveCustomer(c) {
  return {
    id: Number(c.id),
    auth_user_id: c.auth_user_id ? String(c.auth_user_id) : null,
    full_name: String(c.full_name || ""),
    email: String(c.email || ""),
    phone: String(c.phone || ""),
    delivery_address: String(c.delivery_address || ""),
    email_verified: Boolean(c.email_verified),
    account_status: c.account_status || "Unverified",
    verified_at: c.verified_at ? String(c.verified_at) : null,
    last_login_at: c.last_login_at ? String(c.last_login_at) : null,
    created_at: String(c.created_at || ""),
    updated_at: String(c.updated_at || "")
  };
}
function stripPublicSubscriber(s) {
  return {
    id: Number(s.id),
    customer_id: s.customer_id === null || s.customer_id === void 0 ? null : Number(s.customer_id),
    auth_user_id: s.auth_user_id ? String(s.auth_user_id) : null,
    email: String(s.email || ""),
    subscriber_name: String(s.subscriber_name || ""),
    status: s.status || "Pending",
    verification_status: Boolean(s.verification_status),
    subscribed_at: s.subscribed_at ? String(s.subscribed_at) : null,
    unsubscribed_at: s.unsubscribed_at ? String(s.unsubscribed_at) : null,
    created_at: String(s.created_at || ""),
    updated_at: String(s.updated_at || "")
  };
}
async function readFallbackCustomers() {
  return readSupabaseSettingJson(FALLBACK_KEYS.customers, []);
}
async function writeFallbackCustomers(rows) {
  await writeSupabaseSettingJson(FALLBACK_KEYS.customers, rows);
}
async function readFallbackSubscribers() {
  return readSupabaseSettingJson(FALLBACK_KEYS.subscribers, []);
}
async function writeFallbackSubscribers(rows) {
  await writeSupabaseSettingJson(FALLBACK_KEYS.subscribers, rows);
}
async function readFallbackEmailLogs() {
  return readSupabaseSettingJson(FALLBACK_KEYS.emailLogs, []);
}
async function writeFallbackEmailLogs(rows) {
  await writeSupabaseSettingJson(FALLBACK_KEYS.emailLogs, rows.slice(0, 500));
}
var TOKEN_META_KEY = "_gb_customer_token_meta_v1";
async function upsertTokenMeta(emailNorm, patch) {
  const map = await readSupabaseSettingJson(TOKEN_META_KEY, {});
  const cur = map[emailNorm] || { email_normalized: emailNorm };
  map[emailNorm] = { ...cur, ...patch, email_normalized: emailNorm };
  await writeSupabaseSettingJson(TOKEN_META_KEY, map);
}
async function getTokenMetaByVerifyHash(tokenHash) {
  const map = await readSupabaseSettingJson(TOKEN_META_KEY, {});
  for (const entry of Object.values(map)) {
    if (entry.verify_token_hash && timingSafeTextEqual(entry.verify_token_hash, tokenHash)) {
      return entry;
    }
  }
  return null;
}
async function getTokenMetaByResetHash(tokenHash) {
  const map = await readSupabaseSettingJson(TOKEN_META_KEY, {});
  for (const entry of Object.values(map)) {
    if (entry.reset_token_hash && timingSafeTextEqual(entry.reset_token_hash, tokenHash)) {
      return entry;
    }
  }
  return null;
}
async function findCustomerByEmail(emailNorm) {
  if (await hasNormalizedCustomerTables()) {
    const admin = getSupabaseAdmin();
    const { data } = await admin.from("registered_customers").select("*").eq("email_normalized", emailNorm).maybeSingle();
    return data ? data : null;
  }
  if (await canUseSupabase()) {
    const list = await readFallbackCustomers();
    return list.find((c) => c.email.toLowerCase() === emailNorm) || null;
  }
  const row = getDb().prepare("SELECT * FROM registered_customers WHERE email_normalized = ?").get(emailNorm);
  return row ? {
    id: Number(row.id),
    auth_user_id: row.auth_user_id ? String(row.auth_user_id) : null,
    full_name: String(row.full_name),
    email: String(row.email),
    phone: String(row.phone || ""),
    delivery_address: String(row.delivery_address || ""),
    email_verified: Boolean(row.email_verified),
    account_status: String(row.account_status),
    verified_at: row.verified_at ? String(row.verified_at) : null,
    last_login_at: row.last_login_at ? String(row.last_login_at) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    password_hash: String(row.password_hash || ""),
    verify_token_hash: String(row.verify_token_hash || ""),
    verify_expires_at: row.verify_expires_at ? String(row.verify_expires_at) : null,
    reset_token_hash: String(row.reset_token_hash || ""),
    reset_expires_at: row.reset_expires_at ? String(row.reset_expires_at) : null
  } : null;
}
async function findCustomerById(id) {
  if (await hasNormalizedCustomerTables()) {
    const admin = getSupabaseAdmin();
    const { data } = await admin.from("registered_customers").select("*").eq("id", id).maybeSingle();
    return data ? data : null;
  }
  if (await canUseSupabase()) {
    const list = await readFallbackCustomers();
    return list.find((c) => c.id === id) || null;
  }
  const row = getDb().prepare("SELECT * FROM registered_customers WHERE id = ?").get(id);
  return row ? findCustomerByEmail(String(row.email_normalized)) : null;
}
async function upsertCustomerRecord(input) {
  const emailNorm = normalizeEmail(input.email);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  if (await hasNormalizedCustomerTables()) {
    const admin = getSupabaseAdmin();
    const existing2 = await findCustomerByEmail(emailNorm);
    if (existing2) {
      const { data: data2, error: error2 } = await admin.from("registered_customers").update({
        auth_user_id: input.auth_user_id ?? existing2.auth_user_id,
        full_name: input.full_name || existing2.full_name,
        email: emailNorm,
        email_normalized: emailNorm,
        email_verified: input.email_verified,
        account_status: input.account_status,
        verified_at: input.verified_at !== void 0 ? input.verified_at : existing2.verified_at,
        last_login_at: input.last_login_at !== void 0 ? input.last_login_at : existing2.last_login_at,
        phone: input.phone !== void 0 ? input.phone : existing2.phone,
        delivery_address: input.delivery_address !== void 0 ? input.delivery_address : existing2.delivery_address,
        updated_at: now
      }).eq("id", existing2.id).select("*").single();
      if (error2) throw new Error(error2.message);
      return stripSensitiveCustomer(data2);
    }
    const { data, error } = await admin.from("registered_customers").insert({
      auth_user_id: input.auth_user_id,
      full_name: input.full_name,
      email: emailNorm,
      email_normalized: emailNorm,
      phone: input.phone || "",
      delivery_address: input.delivery_address || "",
      email_verified: input.email_verified,
      account_status: input.account_status,
      verified_at: input.verified_at ?? null,
      last_login_at: input.last_login_at ?? null,
      created_at: now,
      updated_at: now
    }).select("*").single();
    if (error) throw new Error(error.message);
    return stripSensitiveCustomer(data);
  }
  if (await canUseSupabase()) {
    const list = await readFallbackCustomers();
    const idx = list.findIndex((c) => c.email.toLowerCase() === emailNorm);
    if (idx >= 0) {
      const existing2 = list[idx];
      const updated = {
        ...existing2,
        auth_user_id: input.auth_user_id ?? existing2.auth_user_id,
        full_name: input.full_name || existing2.full_name,
        email: emailNorm,
        email_verified: input.email_verified,
        account_status: input.account_status,
        verified_at: input.verified_at !== void 0 ? input.verified_at : existing2.verified_at,
        last_login_at: input.last_login_at !== void 0 ? input.last_login_at : existing2.last_login_at,
        phone: input.phone !== void 0 ? input.phone : existing2.phone,
        delivery_address: input.delivery_address !== void 0 ? input.delivery_address : existing2.delivery_address,
        updated_at: now
      };
      list[idx] = updated;
      await writeFallbackCustomers(list);
      return stripSensitiveCustomer(updated);
    }
    const maxId = list.reduce((m, c) => Math.max(m, Number(c.id) || 0), 0);
    const created = {
      id: maxId + 1,
      auth_user_id: input.auth_user_id,
      full_name: input.full_name,
      email: emailNorm,
      phone: input.phone || "",
      delivery_address: input.delivery_address || "",
      email_verified: input.email_verified,
      account_status: input.account_status,
      verified_at: input.verified_at ?? null,
      last_login_at: input.last_login_at ?? null,
      created_at: now,
      updated_at: now
    };
    list.unshift(created);
    await writeFallbackCustomers(list);
    return stripSensitiveCustomer(created);
  }
  const existing = await findCustomerByEmail(emailNorm);
  const database = getDb();
  if (existing) {
    database.prepare(
      `UPDATE registered_customers
         SET auth_user_id = ?, full_name = ?, email_verified = ?, account_status = ?,
             verified_at = ?, last_login_at = ?, phone = ?, delivery_address = ?,
             password_hash = COALESCE(NULLIF(?, ''), password_hash), updated_at = ?
         WHERE id = ?`
    ).run(
      input.auth_user_id ?? existing.auth_user_id,
      input.full_name || existing.full_name,
      input.email_verified ? 1 : 0,
      input.account_status,
      input.verified_at !== void 0 ? input.verified_at : existing.verified_at,
      input.last_login_at !== void 0 ? input.last_login_at : existing.last_login_at,
      input.phone !== void 0 ? input.phone : existing.phone,
      input.delivery_address !== void 0 ? input.delivery_address : existing.delivery_address,
      input.password_hash || "",
      now,
      existing.id
    );
    await persistDbAfterWrite();
    return stripSensitiveCustomer(await findCustomerById(existing.id));
  }
  const res = database.prepare(
    `INSERT INTO registered_customers
       (auth_user_id, full_name, email, email_normalized, password_hash, phone, delivery_address,
        email_verified, account_status, verified_at, last_login_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    input.auth_user_id,
    input.full_name,
    emailNorm,
    emailNorm,
    input.password_hash || "",
    input.phone || "",
    input.delivery_address || "",
    input.email_verified ? 1 : 0,
    input.account_status,
    input.verified_at ?? null,
    input.last_login_at ?? null,
    now,
    now
  );
  await persistDbAfterWrite();
  return stripSensitiveCustomer(await findCustomerById(Number(res.lastInsertRowid)));
}
async function getSubscriberByEmail(emailNorm) {
  if (await hasNormalizedCustomerTables()) {
    const admin = getSupabaseAdmin();
    const { data } = await admin.from("newsletter_subscribers").select("*").eq("email_normalized", emailNorm).maybeSingle();
    return data ? data : null;
  }
  if (await canUseSupabase()) {
    const list = await readFallbackSubscribers();
    return list.find((s) => s.email_normalized === emailNorm || s.email.toLowerCase() === emailNorm) || null;
  }
  const row = getDb().prepare("SELECT * FROM newsletter_subscribers WHERE email_normalized = ?").get(emailNorm);
  return row ? {
    id: Number(row.id),
    customer_id: row.customer_id === null ? null : Number(row.customer_id),
    auth_user_id: row.auth_user_id ? String(row.auth_user_id) : null,
    email: String(row.email),
    email_normalized: String(row.email_normalized),
    subscriber_name: String(row.subscriber_name || ""),
    status: String(row.status),
    verification_status: Boolean(row.verification_status),
    unsubscribe_token: String(row.unsubscribe_token),
    subscribed_at: row.subscribed_at ? String(row.subscribed_at) : null,
    unsubscribed_at: row.unsubscribed_at ? String(row.unsubscribed_at) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at)
  } : null;
}
async function ensureActiveSubscriberForVerifiedCustomer(customer, preserveUnsubscribed = true) {
  const emailNorm = normalizeEmail(customer.email);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const existing = await getSubscriberByEmail(emailNorm);
  const nextStatus = preserveUnsubscribed && existing?.status === "Unsubscribed" ? "Unsubscribed" : "Active";
  const nextSubscribedAt = existing?.subscribed_at || now;
  const nextUnsubscribedAt = nextStatus === "Unsubscribed" ? existing?.unsubscribed_at || now : null;
  const unsubToken = existing?.unsubscribe_token || randomTokenHex(24);
  if (await hasNormalizedCustomerTables()) {
    const admin = getSupabaseAdmin();
    if (existing) {
      const { data: data2, error: error2 } = await admin.from("newsletter_subscribers").update({
        customer_id: customer.id,
        auth_user_id: customer.auth_user_id,
        subscriber_name: customer.full_name,
        status: nextStatus,
        verification_status: true,
        subscribed_at: nextSubscribedAt,
        unsubscribed_at: nextUnsubscribedAt,
        updated_at: now
      }).eq("id", existing.id).select("*").single();
      if (error2) throw new Error(error2.message);
      return stripPublicSubscriber(data2);
    }
    const { data, error } = await admin.from("newsletter_subscribers").insert({
      customer_id: customer.id,
      auth_user_id: customer.auth_user_id,
      email: emailNorm,
      email_normalized: emailNorm,
      subscriber_name: customer.full_name,
      status: "Active",
      verification_status: true,
      unsubscribe_token: unsubToken,
      subscribed_at: now,
      unsubscribed_at: null,
      created_at: now,
      updated_at: now
    }).select("*").single();
    if (error) throw new Error(error.message);
    return stripPublicSubscriber(data);
  }
  if (await canUseSupabase()) {
    const list = await readFallbackSubscribers();
    const idx = list.findIndex((s) => s.email_normalized === emailNorm || s.email.toLowerCase() === emailNorm);
    if (idx >= 0) {
      const updated = {
        ...list[idx],
        customer_id: customer.id,
        auth_user_id: customer.auth_user_id,
        subscriber_name: customer.full_name,
        status: nextStatus,
        verification_status: true,
        subscribed_at: nextSubscribedAt,
        unsubscribed_at: nextUnsubscribedAt,
        updated_at: now
      };
      list[idx] = updated;
      await writeFallbackSubscribers(list);
      return stripPublicSubscriber(updated);
    }
    const maxId = list.reduce((m, s) => Math.max(m, Number(s.id) || 0), 0);
    const created = {
      id: maxId + 1,
      customer_id: customer.id,
      auth_user_id: customer.auth_user_id,
      email: emailNorm,
      email_normalized: emailNorm,
      subscriber_name: customer.full_name,
      status: "Active",
      verification_status: true,
      unsubscribe_token: unsubToken,
      subscribed_at: now,
      unsubscribed_at: null,
      created_at: now,
      updated_at: now
    };
    list.unshift(created);
    await writeFallbackSubscribers(list);
    return stripPublicSubscriber(created);
  }
  const database = getDb();
  if (existing) {
    database.prepare(
      `UPDATE newsletter_subscribers
         SET customer_id = ?, auth_user_id = ?, subscriber_name = ?, status = ?,
             verification_status = 1, subscribed_at = ?, unsubscribed_at = ?, updated_at = ?
         WHERE id = ?`
    ).run(
      customer.id,
      customer.auth_user_id,
      customer.full_name,
      nextStatus,
      nextSubscribedAt,
      nextUnsubscribedAt,
      now,
      existing.id
    );
    await persistDbAfterWrite();
    return stripPublicSubscriber(await getSubscriberByEmail(emailNorm));
  }
  database.prepare(
    `INSERT INTO newsletter_subscribers
       (customer_id, auth_user_id, email, email_normalized, subscriber_name, status,
        verification_status, unsubscribe_token, subscribed_at, unsubscribed_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'Active', 1, ?, ?, NULL, ?, ?)`
  ).run(
    customer.id,
    customer.auth_user_id,
    emailNorm,
    emailNorm,
    customer.full_name,
    unsubToken,
    now,
    now,
    now
  );
  await persistDbAfterWrite();
  return stripPublicSubscriber(await getSubscriberByEmail(emailNorm));
}
async function registerPublicCustomer(input) {
  const fullName = input.fullName.trim();
  if (fullName.length < 2) {
    throw new Error("Please enter your full name (at least 2 characters).");
  }
  const emailNorm = validateEmailAddress(input.email);
  if (!emailNorm) {
    throw new Error("Please enter a valid email address.");
  }
  const pwErr = validateCustomerPassword(input.password);
  if (pwErr) {
    throw new Error(pwErr);
  }
  if (input.password !== input.confirmPassword) {
    throw new Error("Password and Confirm Password do not match.");
  }
  const existingCustomer = await findCustomerByEmail(emailNorm);
  if (existingCustomer) {
    throw new Error("An account with this email already exists. Please sign in or use Forgot Password.");
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const usingSupabase = await canUseSupabase();
  const emailStatus = getEmailServiceStatus();
  let authUserId = null;
  let verificationSent = false;
  let provider = emailStatus.provider;
  if (usingSupabase) {
    const admin = hasSupabaseServiceRole() ? getSupabaseAdmin() : null;
    const anon = getSupabaseAnon();
    if (admin) {
      const { data: createdAuth, error: createErr } = await admin.auth.admin.createUser({
        email: emailNorm,
        password: input.password,
        email_confirm: true,
        user_metadata: { full_name: fullName, role: "customer" }
      });
      if (createErr) {
        if (/already|registered|exists/i.test(createErr.message)) {
          throw new Error("An account with this email already exists. Please sign in instead.");
        }
        throw new Error(createErr.message || "Unable to register customer account.");
      }
      authUserId = createdAuth?.user?.id || null;
    } else if (anon) {
      const { data: signUpData, error: signUpErr } = await anon.auth.signUp({
        email: emailNorm,
        password: input.password,
        options: {
          data: { full_name: fullName, role: "customer" }
        }
      });
      if (signUpErr) {
        if (/already|registered|exists/i.test(signUpErr.message)) {
          throw new Error("An account with this email already exists. Please sign in instead.");
        }
        throw new Error(signUpErr.message || "Unable to register customer account.");
      }
      if (signUpData?.user && Array.isArray(signUpData.user.identities) && signUpData.user.identities.length === 0) {
        throw new Error("An account with this email already exists. Please sign in instead.");
      }
      authUserId = signUpData?.user?.id || null;
    } else {
      throw new Error("Supabase Authentication is not configured on the server.");
    }
    const customer2 = await upsertCustomerRecord({
      auth_user_id: authUserId,
      full_name: fullName,
      email: emailNorm,
      email_verified: true,
      account_status: "Active",
      verified_at: now,
      last_login_at: now
    });
    const subscriber2 = await ensureActiveSubscriberForVerifiedCustomer(customer2, true);
    if (emailStatus.configured) {
      try {
        const settings = await getPublicSettings3();
        const accountUrl = `${input.appUrl.replace(/\/+$/, "")}/?view=account`;
        const sendRes = await sendCustomerVerificationEmail({
          email: emailNorm,
          fullName,
          verifyUrl: accountUrl,
          siteName: settings.site_name
        });
        verificationSent = sendRes.ok;
        provider = sendRes.provider;
      } catch {
      }
    }
    return {
      customer: customer2,
      subscriber: subscriber2,
      autoLoggedIn: true,
      verificationSent,
      provider,
      message: "Account created and signed in automatically! Your session will stay active until you sign out."
    };
  }
  const customer = await upsertCustomerRecord({
    auth_user_id: null,
    full_name: fullName,
    email: emailNorm,
    email_verified: true,
    account_status: "Active",
    verified_at: now,
    last_login_at: now,
    password_hash: hashSecret(input.password)
  });
  const subscriber = await ensureActiveSubscriberForVerifiedCustomer(customer, true);
  if (emailStatus.configured) {
    try {
      const settings = await getPublicSettings3();
      const accountUrl = `${input.appUrl.replace(/\/+$/, "")}/?view=account`;
      const sendRes = await sendCustomerVerificationEmail({
        email: emailNorm,
        fullName,
        verifyUrl: accountUrl,
        siteName: settings.site_name
      });
      verificationSent = sendRes.ok;
      provider = sendRes.provider;
    } catch {
    }
  }
  return {
    customer,
    subscriber,
    autoLoggedIn: true,
    verificationSent,
    provider,
    message: "Account created and signed in automatically! Your session will stay active until you sign out."
  };
}
async function resendCustomerVerification(rawEmail, appUrl) {
  const emailNorm = validateEmailAddress(rawEmail);
  if (!emailNorm) {
    throw new Error("Please enter a valid email address.");
  }
  const customer = await findCustomerByEmail(emailNorm);
  if (!customer) {
    return {
      sent: true,
      provider: "supabase-auth",
      message: "If an unverified account exists for this email, a fresh verification email has been sent."
    };
  }
  if (customer.email_verified && customer.account_status === "Active") {
    throw new Error("This email address is already verified. You can sign in now.");
  }
  const rawVerifyToken = randomTokenHex(24);
  const verifyTokenHash = sha256Hex(rawVerifyToken);
  const verifyExpiresAt = new Date(Date.now() + VERIFY_TOKEN_TTL_MS).toISOString();
  const verifyUrl = `${appUrl.replace(/\/+$/, "")}/?view=account&verify_token=${encodeURIComponent(
    rawVerifyToken
  )}`;
  const emailStatus = getEmailServiceStatus();
  const settings = await getPublicSettings3();
  if (await canUseSupabase()) {
    await upsertTokenMeta(emailNorm, {
      verify_token_hash: verifyTokenHash,
      verify_expires_at: verifyExpiresAt
    });
    if (emailStatus.configured) {
      const sendRes = await sendCustomerVerificationEmail({
        email: emailNorm,
        fullName: customer.full_name,
        verifyUrl,
        siteName: settings.site_name
      });
      return {
        sent: sendRes.ok,
        provider: sendRes.provider,
        message: sendRes.ok ? "Verification email resent! Check your inbox and spam folder." : sendRes.error || "Unable to send verification email right now."
      };
    }
    const anon = getSupabaseAnon();
    if (anon) {
      const { error } = await anon.auth.resend({
        type: "signup",
        email: emailNorm,
        options: {
          emailRedirectTo: `${appUrl.replace(/\/+$/, "")}/?view=account&auth_action=verify`
        }
      });
      if (error) {
        throw new Error(error.message || "Unable to resend verification email.");
      }
      return {
        sent: true,
        provider: "supabase-auth",
        message: "Verification email resent via Supabase Auth! Check your inbox."
      };
    }
  } else {
    getDb().prepare("UPDATE registered_customers SET verify_token_hash = ?, verify_expires_at = ? WHERE id = ?").run(verifyTokenHash, verifyExpiresAt, customer.id);
    await persistDbAfterWrite();
    if (emailStatus.configured) {
      const sendRes = await sendCustomerVerificationEmail({
        email: emailNorm,
        fullName: customer.full_name,
        verifyUrl,
        siteName: settings.site_name
      });
      return {
        sent: sendRes.ok,
        provider: sendRes.provider,
        message: sendRes.ok ? "Verification email resent!" : sendRes.error || "Send failed."
      };
    }
  }
  return {
    sent: false,
    provider: "none",
    message: "Email provider is not configured on this server yet."
  };
}
async function verifyCustomerEmail(input) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const usingSupabase = await canUseSupabase();
  let verifiedEmail = "";
  let verifiedAuthUserId = null;
  let fallbackName = "Customer";
  if (usingSupabase) {
    const admin = hasSupabaseServiceRole() ? getSupabaseAdmin() : null;
    const anon = getSupabaseAnon();
    if (input.verifyToken?.trim()) {
      const tokenHash = sha256Hex(input.verifyToken.trim());
      const meta = await getTokenMetaByVerifyHash(tokenHash);
      if (!meta || meta.verify_expires_at && new Date(meta.verify_expires_at).getTime() < Date.now()) {
        throw new Error("Verification link is invalid or has expired. Please request a new one.");
      }
      verifiedEmail = meta.email_normalized;
      const cust = await findCustomerByEmail(verifiedEmail);
      if (!cust) {
        throw new Error("Customer account not found.");
      }
      verifiedAuthUserId = cust.auth_user_id;
      fallbackName = cust.full_name;
      if (admin && verifiedAuthUserId) {
        await admin.auth.admin.updateUserById(verifiedAuthUserId, { email_confirm: true });
      }
      await upsertTokenMeta(verifiedEmail, { verify_token_hash: "", verify_expires_at: null });
    } else if (input.tokenHash?.trim() && anon) {
      const otpType = input.type === "email" ? "email" : "signup";
      const { data, error } = await anon.auth.verifyOtp({
        token_hash: input.tokenHash.trim(),
        type: otpType
      });
      if (error || !data?.user?.email) {
        throw new Error(error?.message || "Invalid or expired Supabase verification link.");
      }
      verifiedEmail = normalizeEmail(data.user.email);
      verifiedAuthUserId = data.user.id;
      fallbackName = String(data.user.user_metadata?.full_name || verifiedEmail.split("@")[0]);
    } else if (input.code?.trim() && anon) {
      const { data, error } = await anon.auth.exchangeCodeForSession(input.code.trim());
      if (error || !data?.user?.email) {
        throw new Error(error?.message || "Invalid or expired verification code.");
      }
      verifiedEmail = normalizeEmail(data.user.email);
      verifiedAuthUserId = data.user.id;
      fallbackName = String(data.user.user_metadata?.full_name || verifiedEmail.split("@")[0]);
    } else if (input.accessToken?.trim()) {
      const reader = admin || anon;
      if (!reader) throw new Error("Supabase Auth unavailable.");
      const { data, error } = await reader.auth.getUser(input.accessToken.trim());
      if (error || !data?.user?.email) {
        throw new Error(error?.message || "Verification session is invalid or expired.");
      }
      if (!data.user.email_confirmed_at) {
        throw new Error("Email confirmation is not completed yet.");
      }
      verifiedEmail = normalizeEmail(data.user.email);
      verifiedAuthUserId = data.user.id;
      fallbackName = String(data.user.user_metadata?.full_name || verifiedEmail.split("@")[0]);
    } else {
      throw new Error("Missing verification token.");
    }
  } else {
    if (!input.verifyToken?.trim()) {
      throw new Error("Missing verification token.");
    }
    const tokenHash = sha256Hex(input.verifyToken.trim());
    const row = getDb().prepare("SELECT * FROM registered_customers WHERE verify_token_hash = ?").get(tokenHash);
    if (!row) {
      throw new Error("Verification link is invalid or already used.");
    }
    if (row.verify_expires_at && new Date(String(row.verify_expires_at)).getTime() < Date.now()) {
      throw new Error("Verification link has expired. Please request a new one.");
    }
    verifiedEmail = String(row.email_normalized);
    fallbackName = String(row.full_name || "Customer");
    getDb().prepare("UPDATE registered_customers SET verify_token_hash = '', verify_expires_at = NULL WHERE id = ?").run(Number(row.id));
    await persistDbAfterWrite();
  }
  const existing = await findCustomerByEmail(verifiedEmail);
  const activeCustomer = await upsertCustomerRecord({
    auth_user_id: verifiedAuthUserId || existing?.auth_user_id || null,
    full_name: existing?.full_name || fallbackName,
    email: verifiedEmail,
    email_verified: true,
    account_status: existing?.account_status === "Suspended" ? "Suspended" : "Active",
    verified_at: existing?.verified_at || now,
    last_login_at: now
  });
  if (activeCustomer.account_status === "Suspended") {
    throw new Error("This account has been suspended. Contact support for assistance.");
  }
  const subscriber = await ensureActiveSubscriberForVerifiedCustomer(activeCustomer, true);
  return { customer: activeCustomer, subscriber };
}
async function loginCustomer(input) {
  const emailNorm = validateEmailAddress(input.email);
  if (!emailNorm || !input.password) {
    throw new Error("Please enter a valid email address and password.");
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const usingSupabase = await canUseSupabase();
  let authUserId = null;
  let supabaseConfirmedAt = null;
  let metaFullName = "";
  if (usingSupabase) {
    const anon = getSupabaseAnon();
    if (!anon) {
      throw new Error("Supabase Authentication is not configured.");
    }
    const { data: authData, error: authErr } = await anon.auth.signInWithPassword({
      email: emailNorm,
      password: input.password
    });
    if (authErr || !authData?.user) {
      if (authErr && /email not confirmed/i.test(authErr.message)) {
        const err = new Error("Please verify your email address before signing in.");
        err.code = "EMAIL_NOT_VERIFIED";
        err.status = 403;
        throw err;
      }
      throw new Error("Invalid email or password.");
    }
    authUserId = authData.user.id;
    supabaseConfirmedAt = authData.user.email_confirmed_at || null;
    metaFullName = String(authData.user.user_metadata?.full_name || emailNorm.split("@")[0]);
    let customer2 = await findCustomerByEmail(emailNorm);
    if (!customer2) {
      customer2 = {
        id: 0,
        auth_user_id: authUserId,
        full_name: metaFullName,
        email: emailNorm,
        phone: "",
        delivery_address: "",
        email_verified: Boolean(supabaseConfirmedAt),
        account_status: supabaseConfirmedAt ? "Active" : "Unverified",
        verified_at: supabaseConfirmedAt,
        last_login_at: now,
        created_at: now,
        updated_at: now
      };
    }
    if (customer2.account_status === "Suspended") {
      const err = new Error("Your account has been suspended. Please contact support.");
      err.status = 403;
      throw err;
    }
    const updated2 = await upsertCustomerRecord({
      auth_user_id: authUserId,
      full_name: customer2.full_name || metaFullName,
      email: emailNorm,
      email_verified: true,
      account_status: "Active",
      verified_at: customer2.verified_at || supabaseConfirmedAt || now,
      last_login_at: now
    });
    const subscriber2 = await ensureActiveSubscriberForVerifiedCustomer(updated2, true);
    return { customer: updated2, subscriber: subscriber2 };
  }
  const customer = await findCustomerByEmail(emailNorm);
  if (!customer || !customer.password_hash || !verifySecret(input.password, customer.password_hash)) {
    throw new Error("Invalid email or password.");
  }
  if (customer.account_status === "Suspended") {
    const err = new Error("Your account has been suspended.");
    err.status = 403;
    throw err;
  }
  const updated = await upsertCustomerRecord({
    auth_user_id: customer.auth_user_id,
    full_name: customer.full_name,
    email: emailNorm,
    email_verified: true,
    account_status: "Active",
    verified_at: customer.verified_at || now,
    last_login_at: now
  });
  const subscriber = await ensureActiveSubscriberForVerifiedCustomer(updated, true);
  return { customer: updated, subscriber };
}
async function loginOrCreateOAuthCustomer(input) {
  const emailNorm = validateEmailAddress(input.email);
  if (!emailNorm) {
    throw new Error("Your social account did not provide a valid email address.");
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const cleanName = String(input.fullName || "").trim().slice(0, 120) || emailNorm.split("@")[0];
  const existing = await findCustomerByEmail(emailNorm);
  if (existing && existing.account_status === "Suspended") {
    const err = new Error("Your account has been suspended. Please contact support.");
    err.status = 403;
    throw err;
  }
  let authUserId = existing?.auth_user_id || null;
  if (!authUserId && await canUseSupabase() && hasSupabaseServiceRole()) {
    const admin = getSupabaseAdmin();
    try {
      const { data: created } = await admin.auth.admin.createUser({
        email: emailNorm,
        email_confirm: true,
        password: randomTokenHex(24) + "Aa1!",
        user_metadata: {
          full_name: cleanName,
          role: "customer",
          oauth_provider: input.provider,
          oauth_provider_id: input.providerUserId
        }
      });
      if (created?.user?.id) {
        authUserId = created.user.id;
      }
    } catch {
    }
  }
  const customer = await upsertCustomerRecord({
    auth_user_id: authUserId,
    full_name: existing?.full_name || cleanName,
    email: emailNorm,
    phone: existing?.phone,
    delivery_address: existing?.delivery_address,
    email_verified: true,
    account_status: "Active",
    verified_at: existing?.verified_at || now,
    last_login_at: now
  });
  const subscriber = await ensureActiveSubscriberForVerifiedCustomer(customer, true);
  return { customer, subscriber };
}
async function startCustomerPasswordReset(rawEmail, appUrl) {
  const emailNorm = validateEmailAddress(rawEmail);
  if (!emailNorm) {
    throw new Error("Please enter a valid email address.");
  }
  const genericMessage = "If an account exists for this email address, a password reset link has been sent.";
  const customer = await findCustomerByEmail(emailNorm);
  if (!customer) {
    return { sent: true, provider: "none", message: genericMessage };
  }
  const rawResetToken = randomTokenHex(24);
  const resetTokenHash = sha256Hex(rawResetToken);
  const resetExpiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS).toISOString();
  const resetUrl = `${appUrl.replace(/\/+$/, "")}/?view=account&reset_token=${encodeURIComponent(
    rawResetToken
  )}`;
  const emailStatus = getEmailServiceStatus();
  const settings = await getPublicSettings3();
  if (await canUseSupabase()) {
    await upsertTokenMeta(emailNorm, {
      reset_token_hash: resetTokenHash,
      reset_expires_at: resetExpiresAt
    });
    if (emailStatus.configured) {
      const sendRes = await sendCustomerPasswordResetEmail({
        email: emailNorm,
        fullName: customer.full_name,
        resetUrl,
        siteName: settings.site_name
      });
      return { sent: sendRes.ok, provider: sendRes.provider, message: genericMessage };
    }
    const anon = getSupabaseAnon();
    if (anon) {
      await anon.auth.resetPasswordForEmail(emailNorm, {
        redirectTo: `${appUrl.replace(/\/+$/, "")}/?view=account&auth_action=reset`
      });
      return { sent: true, provider: "supabase-auth", message: genericMessage };
    }
  } else {
    getDb().prepare("UPDATE registered_customers SET reset_token_hash = ?, reset_expires_at = ? WHERE id = ?").run(resetTokenHash, resetExpiresAt, customer.id);
    await persistDbAfterWrite();
    if (emailStatus.configured) {
      const sendRes = await sendCustomerPasswordResetEmail({
        email: emailNorm,
        fullName: customer.full_name,
        resetUrl,
        siteName: settings.site_name
      });
      return { sent: sendRes.ok, provider: sendRes.provider, message: genericMessage };
    }
  }
  return { sent: false, provider: "none", message: genericMessage };
}
async function completeCustomerPasswordReset(input) {
  const pwErr = validateCustomerPassword(input.newPassword);
  if (pwErr) throw new Error(pwErr);
  if (input.newPassword !== input.confirmPassword) {
    throw new Error("Password and Confirm Password do not match.");
  }
  const usingSupabase = await canUseSupabase();
  if (usingSupabase) {
    const admin = hasSupabaseServiceRole() ? getSupabaseAdmin() : null;
    const anon = getSupabaseAnon();
    if (input.resetToken?.trim()) {
      const tokenHash2 = sha256Hex(input.resetToken.trim());
      const meta = await getTokenMetaByResetHash(tokenHash2);
      if (!meta || meta.reset_expires_at && new Date(meta.reset_expires_at).getTime() < Date.now()) {
        throw new Error("Password reset link is invalid or has expired.");
      }
      const customer = await findCustomerByEmail(meta.email_normalized);
      if (!customer || !customer.auth_user_id || !admin) {
        throw new Error("Unable to reset password for this account.");
      }
      const { error } = await admin.auth.admin.updateUserById(customer.auth_user_id, {
        password: input.newPassword
      });
      if (error) throw new Error(error.message);
      await upsertTokenMeta(meta.email_normalized, { reset_token_hash: "", reset_expires_at: null });
      return;
    }
    if (input.tokenHash?.trim() && anon && admin) {
      const { data, error } = await anon.auth.verifyOtp({
        token_hash: input.tokenHash.trim(),
        type: "recovery"
      });
      if (error || !data?.user?.id) {
        throw new Error(error?.message || "Recovery link is invalid or has expired.");
      }
      const upd = await admin.auth.admin.updateUserById(data.user.id, {
        password: input.newPassword
      });
      if (upd.error) throw new Error(upd.error.message);
      return;
    }
    if (input.accessToken?.trim() && admin) {
      const { data, error } = await admin.auth.getUser(input.accessToken.trim());
      if (error || !data?.user?.id) {
        throw new Error("Recovery session is invalid or has expired.");
      }
      const upd = await admin.auth.admin.updateUserById(data.user.id, {
        password: input.newPassword
      });
      if (upd.error) throw new Error(upd.error.message);
      return;
    }
    throw new Error("Missing password reset token.");
  }
  if (!input.resetToken?.trim()) {
    throw new Error("Missing password reset token.");
  }
  const tokenHash = sha256Hex(input.resetToken.trim());
  const row = getDb().prepare("SELECT id, reset_expires_at FROM registered_customers WHERE reset_token_hash = ?").get(tokenHash);
  if (!row) {
    throw new Error("Password reset link is invalid or already used.");
  }
  if (row.reset_expires_at && new Date(row.reset_expires_at).getTime() < Date.now()) {
    throw new Error("Password reset link has expired.");
  }
  getDb().prepare(
    "UPDATE registered_customers SET password_hash = ?, reset_token_hash = '', reset_expires_at = NULL, updated_at = ? WHERE id = ?"
  ).run(hashSecret(input.newPassword), (/* @__PURE__ */ new Date()).toISOString(), row.id);
  await persistDbAfterWrite();
}
async function requireCustomer(req, res, next) {
  if (!verifyCookieCsrf(req)) {
    res.status(403).json({ error: "Cross-site request validation failed." });
    return;
  }
  const payload = readCustomerCookieToken(req);
  if (!payload) {
    res.status(401).json({ error: "Customer sign in required." });
    return;
  }
  try {
    const customer = await findCustomerByEmail(payload.email);
    if (!customer || !customer.email_verified || customer.account_status !== "Active") {
      clearCustomerSessionCookie(req, res);
      res.status(401).json({ error: "Customer session is no longer active." });
      return;
    }
    req.customer = stripSensitiveCustomer(customer);
    next();
  } catch (err) {
    next(err);
  }
}
async function getAuthenticatedCustomerState(req) {
  const payload = readCustomerCookieToken(req);
  if (!payload) return null;
  const raw = await findCustomerByEmail(payload.email);
  if (!raw || !raw.email_verified || raw.account_status !== "Active") {
    return null;
  }
  const customer = stripSensitiveCustomer(raw);
  const sub = await getSubscriberByEmail(customer.email.toLowerCase());
  return {
    customer,
    subscriber: sub ? stripPublicSubscriber(sub) : null
  };
}
async function updateCustomerProfile(customerId, emailNorm, updates) {
  const existing = await findCustomerByEmail(emailNorm);
  if (!existing || existing.id !== customerId) {
    throw new Error("Customer account not found.");
  }
  const updated = await upsertCustomerRecord({
    auth_user_id: existing.auth_user_id,
    full_name: updates.full_name.trim() || existing.full_name,
    email: existing.email,
    email_verified: existing.email_verified,
    account_status: existing.account_status,
    phone: updates.phone.trim(),
    delivery_address: updates.delivery_address.trim()
  });
  const sub = await getSubscriberByEmail(emailNorm);
  if (sub) {
    if (await hasNormalizedCustomerTables()) {
      await getSupabaseAdmin().from("newsletter_subscribers").update({ subscriber_name: updated.full_name, updated_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", sub.id);
    } else if (await canUseSupabase()) {
      const list = await readFallbackSubscribers();
      const idx = list.findIndex((s) => s.id === sub.id);
      if (idx >= 0) {
        list[idx] = { ...list[idx], subscriber_name: updated.full_name, updated_at: (/* @__PURE__ */ new Date()).toISOString() };
        await writeFallbackSubscribers(list);
      }
    } else {
      getDb().prepare("UPDATE newsletter_subscribers SET subscriber_name = ?, updated_at = ? WHERE id = ?").run(updated.full_name, (/* @__PURE__ */ new Date()).toISOString(), sub.id);
      await persistDbAfterWrite();
    }
  }
  const freshSub = await getSubscriberByEmail(emailNorm);
  return {
    customer: updated,
    subscriber: freshSub ? stripPublicSubscriber(freshSub) : null
  };
}
async function linkOrderToCustomer(orderId, customer) {
  const emailNorm = normalizeEmail(customer.email);
  try {
    if (await canUseSupabase()) {
      const admin = getSupabaseAdmin();
      if (await hasNormalizedCustomerTables()) {
        await admin.from("orders").update({
          registered_customer_id: customer.id,
          customer_email: emailNorm
        }).eq("id", orderId);
      } else {
        const orderLinks = await readSupabaseSettingJson(
          "_gb_order_customer_emails_v1",
          {}
        );
        orderLinks[String(orderId)] = emailNorm;
        await writeSupabaseSettingJson("_gb_order_customer_emails_v1", orderLinks);
      }
      return;
    }
    getDb().prepare("UPDATE orders SET registered_customer_id = ?, customer_email = ? WHERE id = ?").run(customer.id, emailNorm, orderId);
    await persistDbAfterWrite();
  } catch (err) {
    console.warn("[OrderCustomerLink] Non-fatal link warning:", err);
  }
}
async function listOrdersForCustomer(customer) {
  const emailNorm = normalizeEmail(customer.email);
  const phoneNorm = normalizePhone(customer.phone || "");
  if (await canUseSupabase()) {
    const admin = getSupabaseAdmin();
    const allOrders = await listAllOrders2();
    const matchedIds = /* @__PURE__ */ new Set();
    if (await hasNormalizedCustomerTables()) {
      const { data: rows2 } = await admin.from("orders").select("id, registered_customer_id, customer_email, customer_phone_normalized");
      for (const r of rows2 || []) {
        if (Number(r.registered_customer_id) === customer.id || String(r.customer_email || "").toLowerCase() === emailNorm || phoneNorm.length >= 6 && String(r.customer_phone_normalized || "") === phoneNorm) {
          matchedIds.add(Number(r.id));
        }
      }
    } else {
      const orderLinks = await readSupabaseSettingJson(
        "_gb_order_customer_emails_v1",
        {}
      );
      for (const o of allOrders) {
        if (orderLinks[String(o.id)] === emailNorm || phoneNorm.length >= 6 && normalizePhone(o.customer_phone) === phoneNorm) {
          matchedIds.add(o.id);
        }
      }
    }
    return allOrders.filter((o) => matchedIds.has(o.id));
  }
  const allLocal = listAllOrders();
  const rows = getDb().prepare(
    `SELECT id FROM orders
       WHERE registered_customer_id = ?
          OR LOWER(customer_email) = ?
          OR (? <> '' AND customer_phone_normalized = ?)`
  ).all(customer.id, emailNorm, phoneNorm.length >= 6 ? phoneNorm : "", phoneNorm);
  const idSet = new Set(rows.map((r) => Number(r.id)));
  return allLocal.filter((o) => idSet.has(o.id));
}
async function unsubscribeByToken(token) {
  const cleanToken = token.trim();
  if (!cleanToken) {
    throw new Error("Missing unsubscribe token.");
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  if (await hasNormalizedCustomerTables()) {
    const admin = getSupabaseAdmin();
    const { data: sub, error } = await admin.from("newsletter_subscribers").select("*").eq("unsubscribe_token", cleanToken).maybeSingle();
    if (error) throw new Error(error.message);
    if (!sub) {
      throw new Error("Unsubscribe link is invalid or expired.");
    }
    const { error: updErr } = await admin.from("newsletter_subscribers").update({
      status: "Unsubscribed",
      unsubscribed_at: sub.unsubscribed_at || now,
      updated_at: now
    }).eq("id", sub.id);
    if (updErr) throw new Error(updErr.message);
    return {
      ok: true,
      email: String(sub.email),
      unsubscribedAt: String(sub.unsubscribed_at || now),
      message: "You have been unsubscribed from product & offer emails. Your GENIE BAZAR customer account and orders remain active."
    };
  }
  if (await canUseSupabase()) {
    const list = await readFallbackSubscribers();
    const idx = list.findIndex((s) => timingSafeTextEqual(s.unsubscribe_token, cleanToken));
    if (idx < 0) {
      throw new Error("Unsubscribe link is invalid or expired.");
    }
    const existing = list[idx];
    const unsubAt2 = existing.unsubscribed_at || now;
    list[idx] = {
      ...existing,
      status: "Unsubscribed",
      unsubscribed_at: unsubAt2,
      updated_at: now
    };
    await writeFallbackSubscribers(list);
    return {
      ok: true,
      email: existing.email,
      unsubscribedAt: unsubAt2,
      message: "You have been unsubscribed from product & offer emails. Your GENIE BAZAR customer account and orders remain active."
    };
  }
  const database = getDb();
  const row = database.prepare("SELECT id, email, unsubscribed_at FROM newsletter_subscribers WHERE unsubscribe_token = ?").get(cleanToken);
  if (!row) {
    throw new Error("Unsubscribe link is invalid or expired.");
  }
  const unsubAt = row.unsubscribed_at || now;
  database.prepare("UPDATE newsletter_subscribers SET status = 'Unsubscribed', unsubscribed_at = ?, updated_at = ? WHERE id = ?").run(unsubAt, now, row.id);
  await persistDbAfterWrite();
  return {
    ok: true,
    email: row.email,
    unsubscribedAt: unsubAt,
    message: "You have been unsubscribed from product & offer emails. Your GENIE BAZAR customer account and orders remain active."
  };
}
async function updateOwnNewsletterStatus(customer, subscribe) {
  const emailNorm = normalizeEmail(customer.email);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const existing = await getSubscriberByEmail(emailNorm);
  if (!existing) {
    const created = await ensureActiveSubscriberForVerifiedCustomer(customer, false);
    if (subscribe) return created;
  }
  const targetStatus = subscribe ? "Active" : "Unsubscribed";
  const subscribedAt = subscribe ? existing?.subscribed_at || now : existing?.subscribed_at || now;
  const unsubscribedAt = subscribe ? null : now;
  if (await hasNormalizedCustomerTables()) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin.from("newsletter_subscribers").update({
      status: targetStatus,
      subscribed_at: subscribedAt,
      unsubscribed_at: unsubscribedAt,
      updated_at: now
    }).eq("email_normalized", emailNorm).select("*").single();
    if (error) throw new Error(error.message);
    return stripPublicSubscriber(data);
  }
  if (await canUseSupabase()) {
    const list = await readFallbackSubscribers();
    const idx = list.findIndex((s) => s.email_normalized === emailNorm);
    if (idx < 0) throw new Error("Subscriber record not found.");
    list[idx] = {
      ...list[idx],
      status: targetStatus,
      subscribed_at: subscribedAt,
      unsubscribed_at: unsubscribedAt,
      updated_at: now
    };
    await writeFallbackSubscribers(list);
    return stripPublicSubscriber(list[idx]);
  }
  getDb().prepare(
    "UPDATE newsletter_subscribers SET status = ?, subscribed_at = ?, unsubscribed_at = ?, updated_at = ? WHERE email_normalized = ?"
  ).run(targetStatus, subscribedAt, unsubscribedAt, now, emailNorm);
  await persistDbAfterWrite();
  return stripPublicSubscriber(await getSubscriberByEmail(emailNorm));
}
async function subscribePublicNewsletterEmail(rawEmail) {
  const emailNorm = validateEmailAddress(rawEmail);
  if (!emailNorm) {
    throw new Error("\u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u098F\u0995\u099F\u09BF \u09B8\u09A0\u09BF\u0995 \u0987\u09AE\u09C7\u0987\u09B2 \u09A0\u09BF\u0995\u09BE\u09A8\u09BE \u09A6\u09BF\u09A8\u0964");
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const existing = await getSubscriberByEmail(emailNorm);
  if (existing && existing.status === "Active") {
    return {
      ok: true,
      alreadySubscribed: true,
      subscriber: stripPublicSubscriber(existing),
      message: "\u098F\u0987 \u0987\u09AE\u09C7\u0987\u09B2\u099F\u09BF \u0987\u09A4\u09BF\u09AE\u09A7\u09CD\u09AF\u09C7\u0987 \u09B8\u09BE\u09AC\u09B8\u09CD\u0995\u09CD\u09B0\u09BE\u0987\u09AC \u0995\u09B0\u09BE \u0986\u099B\u09C7! \u0986\u09AA\u09A8\u09BF GENIE BAZAR-\u098F\u09B0 \u09B8\u09AC \u0986\u09AA\u09A1\u09C7\u099F \u09AA\u09BE\u09AC\u09C7\u09A8\u0964"
    };
  }
  const unsubToken = existing?.unsubscribe_token || randomTokenHex(24);
  const subscriberName = existing?.subscriber_name || emailNorm.split("@")[0].slice(0, 60);
  if (await hasNormalizedCustomerTables()) {
    const admin = getSupabaseAdmin();
    if (existing) {
      const { data: data2, error: error2 } = await admin.from("newsletter_subscribers").update({
        status: "Active",
        verification_status: true,
        subscribed_at: existing.subscribed_at || now,
        unsubscribed_at: null,
        updated_at: now
      }).eq("id", existing.id).select("*").single();
      if (error2) throw new Error(error2.message);
      return {
        ok: true,
        alreadySubscribed: false,
        subscriber: stripPublicSubscriber(data2),
        message: "\u09A7\u09A8\u09CD\u09AF\u09AC\u09BE\u09A6! \u0986\u09AA\u09A8\u09BF \u09B8\u09AB\u09B2\u09AD\u09BE\u09AC\u09C7 \u09B8\u09BE\u09AC\u09B8\u09CD\u0995\u09CD\u09B0\u09BE\u0987\u09AC \u0995\u09B0\u09C7\u099B\u09C7\u09A8\u0964 GENIE BAZAR-\u098F\u09B0 \u09B8\u09AC \u0986\u09AA\u09A1\u09C7\u099F \u09AA\u09C7\u09DF\u09C7 \u09AF\u09BE\u09AC\u09C7\u09A8\u0964"
      };
    }
    const { data, error } = await admin.from("newsletter_subscribers").insert({
      customer_id: null,
      auth_user_id: null,
      email: emailNorm,
      email_normalized: emailNorm,
      subscriber_name: subscriberName,
      status: "Active",
      verification_status: true,
      unsubscribe_token: unsubToken,
      subscribed_at: now,
      unsubscribed_at: null,
      created_at: now,
      updated_at: now
    }).select("*").single();
    if (error) throw new Error(error.message);
    return {
      ok: true,
      alreadySubscribed: false,
      subscriber: stripPublicSubscriber(data),
      message: "\u09A7\u09A8\u09CD\u09AF\u09AC\u09BE\u09A6! \u0986\u09AA\u09A8\u09BF \u09B8\u09AB\u09B2\u09AD\u09BE\u09AC\u09C7 \u09B8\u09BE\u09AC\u09B8\u09CD\u0995\u09CD\u09B0\u09BE\u0987\u09AC \u0995\u09B0\u09C7\u099B\u09C7\u09A8\u0964 GENIE BAZAR-\u098F\u09B0 \u09B8\u09AC \u0986\u09AA\u09A1\u09C7\u099F \u09AA\u09C7\u09DF\u09C7 \u09AF\u09BE\u09AC\u09C7\u09A8\u0964"
    };
  }
  if (await canUseSupabase()) {
    const list = await readFallbackSubscribers();
    const idx = list.findIndex(
      (s) => s.email_normalized === emailNorm || s.email.toLowerCase() === emailNorm
    );
    if (idx >= 0) {
      list[idx] = {
        ...list[idx],
        status: "Active",
        verification_status: true,
        subscribed_at: list[idx].subscribed_at || now,
        unsubscribed_at: null,
        updated_at: now
      };
      await writeFallbackSubscribers(list);
      return {
        ok: true,
        alreadySubscribed: false,
        subscriber: stripPublicSubscriber(list[idx]),
        message: "\u09A7\u09A8\u09CD\u09AF\u09AC\u09BE\u09A6! \u0986\u09AA\u09A8\u09BF \u09B8\u09AB\u09B2\u09AD\u09BE\u09AC\u09C7 \u09B8\u09BE\u09AC\u09B8\u09CD\u0995\u09CD\u09B0\u09BE\u0987\u09AC \u0995\u09B0\u09C7\u099B\u09C7\u09A8\u0964 GENIE BAZAR-\u098F\u09B0 \u09B8\u09AC \u0986\u09AA\u09A1\u09C7\u099F \u09AA\u09C7\u09DF\u09C7 \u09AF\u09BE\u09AC\u09C7\u09A8\u0964"
      };
    }
    const maxId = list.reduce((m, s) => Math.max(m, Number(s.id) || 0), 0);
    const created = {
      id: maxId + 1,
      customer_id: null,
      auth_user_id: null,
      email: emailNorm,
      email_normalized: emailNorm,
      subscriber_name: subscriberName,
      status: "Active",
      verification_status: true,
      unsubscribe_token: unsubToken,
      subscribed_at: now,
      unsubscribed_at: null,
      created_at: now,
      updated_at: now
    };
    list.unshift(created);
    await writeFallbackSubscribers(list);
    return {
      ok: true,
      alreadySubscribed: false,
      subscriber: stripPublicSubscriber(created),
      message: "\u09A7\u09A8\u09CD\u09AF\u09AC\u09BE\u09A6! \u0986\u09AA\u09A8\u09BF \u09B8\u09AB\u09B2\u09AD\u09BE\u09AC\u09C7 \u09B8\u09BE\u09AC\u09B8\u09CD\u0995\u09CD\u09B0\u09BE\u0987\u09AC \u0995\u09B0\u09C7\u099B\u09C7\u09A8\u0964 GENIE BAZAR-\u098F\u09B0 \u09B8\u09AC \u0986\u09AA\u09A1\u09C7\u099F \u09AA\u09C7\u09DF\u09C7 \u09AF\u09BE\u09AC\u09C7\u09A8\u0964"
    };
  }
  const database = getDb();
  if (existing) {
    database.prepare(
      `UPDATE newsletter_subscribers
         SET status = 'Active', verification_status = 1, subscribed_at = ?, unsubscribed_at = NULL, updated_at = ?
         WHERE id = ?`
    ).run(existing.subscribed_at || now, now, existing.id);
  } else {
    database.prepare(
      `INSERT INTO newsletter_subscribers
         (customer_id, auth_user_id, email, email_normalized, subscriber_name, status,
          verification_status, unsubscribe_token, subscribed_at, unsubscribed_at, created_at, updated_at)
         VALUES (NULL, NULL, ?, ?, ?, 'Active', 1, ?, ?, NULL, ?, ?)`
    ).run(emailNorm, emailNorm, subscriberName, unsubToken, now, now, now);
  }
  await persistDbAfterWrite();
  return {
    ok: true,
    alreadySubscribed: false,
    subscriber: stripPublicSubscriber(await getSubscriberByEmail(emailNorm)),
    message: "\u09A7\u09A8\u09CD\u09AF\u09AC\u09BE\u09A6! \u0986\u09AA\u09A8\u09BF \u09B8\u09AB\u09B2\u09AD\u09BE\u09AC\u09C7 \u09B8\u09BE\u09AC\u09B8\u09CD\u0995\u09CD\u09B0\u09BE\u0987\u09AC \u0995\u09B0\u09C7\u099B\u09C7\u09A8\u0964 GENIE BAZAR-\u098F\u09B0 \u09B8\u09AC \u0986\u09AA\u09A1\u09C7\u099F \u09AA\u09C7\u09DF\u09C7 \u09AF\u09BE\u09AC\u09C7\u09A8\u0964"
  };
}
async function notifySubscribersOnProductPublish(product, appUrl) {
  if (!product.is_active) {
    return {
      attempted: 0,
      sent: 0,
      failed: 0,
      skipped: 0,
      provider: "none",
      providerConfigured: getEmailServiceStatus().configured,
      reason: "Draft / unpublished product \u2014 marketing email skipped."
    };
  }
  const emailStatus = getEmailServiceStatus();
  const settings = await getPublicSettings3();
  let subscribers = [];
  const alreadySentEmails = /* @__PURE__ */ new Set();
  if (await hasNormalizedCustomerTables()) {
    const admin = getSupabaseAdmin();
    const [subsRes, logsRes] = await Promise.all([
      admin.from("newsletter_subscribers").select("*").eq("status", "Active").eq("verification_status", true),
      admin.from("product_email_logs").select("subscriber_email, status").eq("product_id", product.id)
    ]);
    subscribers = subsRes.data || [];
    for (const l of logsRes.data || []) {
      if (l.status === "sent") {
        alreadySentEmails.add(String(l.subscriber_email).toLowerCase());
      }
    }
  } else if (await canUseSupabase()) {
    const [allSubs, allLogs] = await Promise.all([
      readFallbackSubscribers(),
      readFallbackEmailLogs()
    ]);
    subscribers = allSubs.filter((s) => s.status === "Active" && s.verification_status);
    for (const l of allLogs) {
      if (l.product_id === product.id && l.status === "sent") {
        alreadySentEmails.add(l.subscriber_email.toLowerCase());
      }
    }
  } else {
    const database = getDb();
    subscribers = database.prepare("SELECT * FROM newsletter_subscribers WHERE status = 'Active' AND verification_status = 1").all();
    const sentRows = database.prepare("SELECT subscriber_email FROM product_email_logs WHERE product_id = ? AND status = 'sent'").all(product.id);
    for (const r of sentRows) {
      alreadySentEmails.add(r.subscriber_email.toLowerCase());
    }
  }
  const pendingTargets = subscribers.filter(
    (s) => !alreadySentEmails.has(s.email.toLowerCase())
  );
  const skipped = subscribers.length - pendingTargets.length;
  if (pendingTargets.length === 0) {
    return {
      attempted: 0,
      sent: 0,
      failed: 0,
      skipped,
      provider: emailStatus.provider,
      providerConfigured: emailStatus.configured,
      reason: skipped > 0 ? "All active verified subscribers were already notified for this product." : "No active verified newsletter subscribers yet."
    };
  }
  if (!emailStatus.configured) {
    return {
      attempted: pendingTargets.length,
      sent: 0,
      failed: 0,
      skipped,
      provider: emailStatus.provider,
      providerConfigured: false,
      reason: `Product published, but ${pendingTargets.length} subscriber(s) could not be emailed until RESEND_API_KEY or BREVO_API_KEY is added in server Secrets.`
    };
  }
  let sent = 0;
  let failed = 0;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const newLogEntries = [];
  for (const sub of pendingTargets) {
    const res = await sendProductLaunchEmail({
      product,
      subscriberEmail: sub.email,
      subscriberName: sub.subscriber_name,
      unsubscribeToken: sub.unsubscribe_token,
      siteName: settings.site_name,
      currencySymbol: settings.currency_symbol,
      appUrl
    });
    if (res.ok) {
      sent += 1;
    } else {
      failed += 1;
    }
    const logEntry = {
      id: Date.now() + Math.floor(Math.random() * 1e3),
      product_id: product.id,
      product_name: product.name,
      subscriber_email: sub.email.toLowerCase(),
      status: res.ok ? "sent" : "failed",
      provider: res.provider,
      error_message: res.error || "",
      sent_at: now
    };
    newLogEntries.push(logEntry);
    if (await hasNormalizedCustomerTables()) {
      await getSupabaseAdmin().from("product_email_logs").upsert(
        {
          product_id: product.id,
          subscriber_id: sub.id,
          subscriber_email: sub.email.toLowerCase(),
          status: logEntry.status,
          provider: logEntry.provider,
          error_message: logEntry.error_message,
          sent_at: now
        },
        { onConflict: "product_id,subscriber_email" }
      );
    } else if (!await canUseSupabase()) {
      getDb().prepare(
        `INSERT INTO product_email_logs (product_id, subscriber_id, subscriber_email, status, provider, error_message, sent_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(product_id, subscriber_email) DO UPDATE SET
             status = excluded.status, provider = excluded.provider, error_message = excluded.error_message, sent_at = excluded.sent_at`
      ).run(product.id, sub.id, sub.email.toLowerCase(), logEntry.status, logEntry.provider, logEntry.error_message, now);
    }
  }
  if (await canUseSupabase() && !await hasNormalizedCustomerTables()) {
    const existingLogs = await readFallbackEmailLogs();
    const filtered = existingLogs.filter(
      (l) => !(l.product_id === product.id && newLogEntries.some((n) => n.subscriber_email === l.subscriber_email))
    );
    await writeFallbackEmailLogs([...newLogEntries, ...filtered]);
  } else if (!await canUseSupabase()) {
    await persistDbAfterWrite();
  }
  return {
    attempted: pendingTargets.length,
    sent,
    failed,
    skipped,
    provider: emailStatus.provider,
    providerConfigured: true
  };
}
async function getAdminRegisteredCustomersAndSubscribers() {
  const tablesReady = await hasNormalizedCustomerTables(true);
  const emailService = getEmailServiceStatus();
  let customers = [];
  let subscribers = [];
  let emailLogs = [];
  let allOrders = [];
  let orderLinks = {};
  if (tablesReady) {
    const admin = getSupabaseAdmin();
    const [custRes, subRes, logRes, ordersList, orderMetaRes] = await Promise.all([
      admin.from("registered_customers").select("*").order("created_at", { ascending: false }),
      admin.from("newsletter_subscribers").select("*").order("created_at", { ascending: false }),
      admin.from("product_email_logs").select("*, products(name)").order("sent_at", { ascending: false }).limit(100),
      listAllOrders2(),
      admin.from("orders").select("id, registered_customer_id, customer_email, customer_phone_normalized")
    ]);
    customers = custRes.data || [];
    subscribers = subRes.data || [];
    emailLogs = (logRes.data || []).map((row) => ({
      id: Number(row.id),
      product_id: Number(row.product_id),
      product_name: row.products?.name || `Product #${row.product_id}`,
      subscriber_email: String(row.subscriber_email),
      status: String(row.status),
      provider: String(row.provider || ""),
      error_message: String(row.error_message || ""),
      sent_at: String(row.sent_at)
    }));
    allOrders = ordersList;
    for (const r of orderMetaRes.data || []) {
      if (r.customer_email) {
        orderLinks[String(r.id)] = String(r.customer_email).toLowerCase();
      }
    }
  } else if (await canUseSupabase()) {
    const [cList, sList, lList, oList, oLinks] = await Promise.all([
      readFallbackCustomers(),
      readFallbackSubscribers(),
      readFallbackEmailLogs(),
      listAllOrders2(),
      readSupabaseSettingJson("_gb_order_customer_emails_v1", {})
    ]);
    customers = cList;
    subscribers = sList;
    emailLogs = lList;
    allOrders = oList;
    orderLinks = oLinks;
  } else {
    const database = getDb();
    customers = database.prepare("SELECT * FROM registered_customers ORDER BY id DESC").all();
    subscribers = database.prepare("SELECT * FROM newsletter_subscribers ORDER BY id DESC").all();
    emailLogs = database.prepare(
      `SELECT l.*, p.name AS product_name
         FROM product_email_logs l
         LEFT JOIN products p ON p.id = l.product_id
         ORDER BY l.sent_at DESC LIMIT 100`
    ).all();
    allOrders = listAllOrders();
    const oMeta = database.prepare("SELECT id, customer_email FROM orders").all();
    for (const m of oMeta) {
      if (m.customer_email) orderLinks[String(m.id)] = m.customer_email.toLowerCase();
    }
  }
  const subByEmail = /* @__PURE__ */ new Map();
  for (const s of subscribers) {
    subByEmail.set((s.email_normalized || s.email).toLowerCase(), s);
  }
  const enrichedCustomers = customers.map((c) => {
    const clean = stripSensitiveCustomer(c);
    const emailNorm = clean.email.toLowerCase();
    const phoneNorm = normalizePhone(clean.phone || "");
    const matchingOrders = allOrders.filter(
      (o) => orderLinks[String(o.id)] === emailNorm || phoneNorm.length >= 6 && normalizePhone(o.customer_phone) === phoneNorm
    );
    const sub = subByEmail.get(emailNorm);
    return {
      ...clean,
      order_count: matchingOrders.length,
      total_spent: matchingOrders.filter((o) => o.status !== "Cancelled").reduce((sum, o) => sum + Number(o.total_amount || 0), 0),
      newsletter_status: sub?.status || (clean.email_verified ? "Active" : "Pending")
    };
  });
  return {
    registeredCustomers: enrichedCustomers,
    newsletterSubscribers: subscribers.map(stripPublicSubscriber),
    emailLogs,
    emailService,
    customerSchemaTablesReady: tablesReady
  };
}
async function getAdminRegisteredCustomerOrders(customerId) {
  const raw = await findCustomerById(customerId);
  if (!raw) {
    throw new Error("Registered customer not found.");
  }
  const customer = stripSensitiveCustomer(raw);
  const orders = await listOrdersForCustomer(customer);
  return { customer, orders };
}

// server/githubReleases.ts
import { Readable } from "node:stream";
var APP_NAME = "GENIE BAZAR";
var ANDROID_PACKAGE_ID = "com.geniebazar.app";
var REPO_PATTERN = /^[a-zA-Z0-9._-]{1,100}\/[a-zA-Z0-9._-]{1,100}$/;
var CACHE_TTL_MS = 60 * 1e3;
var cachedRelease = null;
function normalizeGitHubRepo(raw) {
  if (typeof raw !== "string") return "";
  let trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("https://github.com/")) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.hostname.toLowerCase() === "github.com") {
        const parts = parsed.pathname.replace(/^\/+|\/+$/g, "").split("/").filter(Boolean);
        if (parts.length >= 2) {
          trimmed = `${parts[0]}/${parts[1].replace(/\.git$/i, "")}`;
        }
      }
    } catch {
      return "";
    }
  }
  trimmed = trimmed.replace(/^\/+|\/+$/g, "").replace(/\.git$/i, "");
  return REPO_PATTERN.test(trimmed) ? trimmed : "";
}
function isValidGitHubRepo(raw) {
  if (!raw || !raw.trim()) return true;
  return Boolean(normalizeGitHubRepo(raw));
}
function isAllowedGitHubDownloadHost(hostname) {
  const lower = hostname.toLowerCase();
  return lower === "github.com" || lower === "api.github.com" || lower === "objects.githubusercontent.com" || lower === "release-assets.githubusercontent.com" || lower === "github-releases.githubusercontent.com" || lower.endsWith(".githubusercontent.com");
}
function sanitizeApkFilename(rawName) {
  const base = rawName.replace(/[\r\n"\\/:*?<>|]+/g, "_").replace(/\s+/g, "-").trim();
  if (!base) return "genie-bazar.apk";
  return base.toLowerCase().endsWith(".apk") ? base : `${base}.apk`;
}
function extractSha256(asset, releaseNotes) {
  const digest = typeof asset.digest === "string" ? asset.digest.trim() : "";
  if (digest.toLowerCase().startsWith("sha256:")) {
    const hash = digest.slice(7).trim();
    if (/^[a-fA-F0-9]{64}$/.test(hash)) return hash.toLowerCase();
  }
  const match = releaseNotes.match(/sha-?256[:\s`]+([a-fA-F0-9]{64})/i);
  return match ? match[1].toLowerCase() : null;
}
function getGitHubHeaders(accept) {
  const headers = {
    Accept: accept,
    "User-Agent": "GENIE-BAZAR-App-Release-Server/1.0"
  };
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}
function pickApkAsset(assets) {
  if (!Array.isArray(assets)) return null;
  const apkAssets = assets.filter((item) => {
    if (!item || typeof item !== "object") return false;
    const name = typeof item.name === "string" ? item.name : "";
    const state = typeof item.state === "string" ? item.state : "uploaded";
    return name.toLowerCase().endsWith(".apk") && state === "uploaded";
  });
  if (apkAssets.length === 0) return null;
  const preferred = apkAssets.find((a) => /release/i.test(String(a.name || ""))) || apkAssets[0];
  return preferred;
}
function stripLeadingVersionV(tag) {
  return tag.trim().replace(/^v(?=\d)/i, "");
}
async function fetchReleaseInternal(configuredRepo, forceRefresh = false) {
  const repo = normalizeGitHubRepo(configuredRepo || process.env.GITHUB_RELEASES_REPO || "");
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  if (!repo) {
    return {
      publicMeta: {
        available: false,
        configured: false,
        repo: "",
        appName: APP_NAME,
        packageId: ANDROID_PACKAGE_ID,
        version: null,
        tagName: null,
        releaseTitle: null,
        releaseNotes: null,
        publishedAt: null,
        apkName: null,
        fileSizeBytes: null,
        sha256: null,
        reason: "Official Android APK release repository is not connected yet. Download will activate automatically once the real APK is published on GitHub Releases.",
        checkedAt: nowIso
      },
      asset: null
    };
  }
  if (!forceRefresh && cachedRelease && cachedRelease.cacheKey === repo && cachedRelease.expiresAt > Date.now()) {
    return { publicMeta: cachedRelease.publicMeta, asset: cachedRelease.asset };
  }
  const [owner, name] = repo.split("/");
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/releases/latest`;
  try {
    const res = await fetch(apiUrl, {
      headers: getGitHubHeaders("application/vnd.github+json"),
      signal: AbortSignal.timeout(1e4)
    });
    let data = null;
    if (res.status === 404) {
      const listUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/releases?per_page=10`;
      const listRes = await fetch(listUrl, {
        headers: getGitHubHeaders("application/vnd.github+json"),
        signal: AbortSignal.timeout(1e4)
      });
      if (listRes.ok) {
        const list = await listRes.json();
        if (Array.isArray(list)) {
          const published = list.filter(
            (item) => Boolean(item && typeof item === "object" && !item.draft)
          );
          data = published.find((item) => Boolean(pickApkAsset(item.assets))) || published[0] || null;
        }
      }
      if (!data) {
        const publicMeta2 = {
          available: false,
          configured: true,
          repo,
          appName: APP_NAME,
          packageId: ANDROID_PACKAGE_ID,
          version: null,
          tagName: null,
          releaseTitle: null,
          releaseNotes: null,
          publishedAt: null,
          apkName: null,
          fileSizeBytes: null,
          sha256: null,
          reason: "No official APK release has been published yet. Please check back soon once the signed release APK is uploaded to GitHub Releases.",
          checkedAt: nowIso
        };
        cachedRelease = {
          cacheKey: repo,
          expiresAt: Date.now() + 3e4,
          publicMeta: publicMeta2,
          asset: null
        };
        return { publicMeta: publicMeta2, asset: null };
      }
    } else if (!res.ok) {
      const publicMeta2 = {
        available: false,
        configured: true,
        repo,
        appName: APP_NAME,
        packageId: ANDROID_PACKAGE_ID,
        version: null,
        tagName: null,
        releaseTitle: null,
        releaseNotes: null,
        publishedAt: null,
        apkName: null,
        fileSizeBytes: null,
        sha256: null,
        reason: "Unable to reach GitHub Releases right now. Please try refreshing in a moment.",
        checkedAt: nowIso
      };
      return { publicMeta: publicMeta2, asset: null };
    } else {
      data = await res.json();
    }
    const tagName = typeof data.tag_name === "string" ? data.tag_name.trim() : "";
    const releaseTitle = typeof data.name === "string" && data.name.trim() ? data.name.trim() : tagName || null;
    const releaseNotes = typeof data.body === "string" ? data.body.trim().slice(0, 4e3) : null;
    const publishedAt = typeof data.published_at === "string" ? data.published_at : null;
    const apk = pickApkAsset(data.assets);
    if (!apk || typeof apk.browser_download_url !== "string") {
      const publicMeta2 = {
        available: false,
        configured: true,
        repo,
        appName: APP_NAME,
        packageId: ANDROID_PACKAGE_ID,
        version: tagName ? stripLeadingVersionV(tagName) : null,
        tagName: tagName || null,
        releaseTitle,
        releaseNotes,
        publishedAt,
        apkName: null,
        fileSizeBytes: null,
        sha256: null,
        reason: "A release exists on GitHub, but no installable .apk file is attached yet. Download will activate automatically when an APK asset is published.",
        checkedAt: nowIso
      };
      cachedRelease = {
        cacheKey: repo,
        expiresAt: Date.now() + 3e4,
        publicMeta: publicMeta2,
        asset: null
      };
      return { publicMeta: publicMeta2, asset: null };
    }
    const parsedDownload = new URL(apk.browser_download_url);
    if (parsedDownload.protocol !== "https:" || !isAllowedGitHubDownloadHost(parsedDownload.hostname)) {
      throw new Error("Unexpected release asset host.");
    }
    const assetName = sanitizeApkFilename(String(apk.name || "genie-bazar.apk"));
    const sizeBytes = Number(apk.size) > 0 ? Math.floor(Number(apk.size)) : 0;
    const sha256 = extractSha256(apk, releaseNotes || "");
    const assetMeta = {
      id: Number(apk.id) || 0,
      name: assetName,
      sizeBytes,
      downloadUrl: parsedDownload.toString(),
      contentType: "application/vnd.android.package-archive",
      sha256
    };
    const publicMeta = {
      available: true,
      configured: true,
      repo,
      appName: APP_NAME,
      packageId: ANDROID_PACKAGE_ID,
      version: tagName ? stripLeadingVersionV(tagName) : "latest",
      tagName: tagName || null,
      releaseTitle,
      releaseNotes,
      publishedAt,
      apkName: assetName,
      fileSizeBytes: sizeBytes > 0 ? sizeBytes : null,
      sha256,
      reason: "",
      checkedAt: nowIso
    };
    cachedRelease = {
      cacheKey: repo,
      expiresAt: Date.now() + CACHE_TTL_MS,
      publicMeta,
      asset: assetMeta
    };
    return { publicMeta, asset: assetMeta };
  } catch {
    const publicMeta = {
      available: false,
      configured: true,
      repo,
      appName: APP_NAME,
      packageId: ANDROID_PACKAGE_ID,
      version: null,
      tagName: null,
      releaseTitle: null,
      releaseNotes: null,
      publishedAt: null,
      apkName: null,
      fileSizeBytes: null,
      sha256: null,
      reason: "Could not verify the latest APK release right now. Please try again shortly.",
      checkedAt: nowIso
    };
    return { publicMeta, asset: null };
  }
}
async function getPublicAppReleaseInfo(configuredRepo, forceRefresh = false) {
  const { publicMeta } = await fetchReleaseInternal(configuredRepo, forceRefresh);
  return publicMeta;
}
function clearAppReleaseCache() {
  cachedRelease = null;
}
async function fetchGitHubAssetWithSafeRedirects(initialUrl) {
  let currentUrl = initialUrl;
  for (let hop = 0; hop < 4; hop++) {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== "https:" || !isAllowedGitHubDownloadHost(parsed.hostname)) {
      throw new Error("Blocked unsafe download redirect target.");
    }
    const res = await fetch(parsed.toString(), {
      headers: getGitHubHeaders("application/octet-stream"),
      redirect: "manual",
      signal: AbortSignal.timeout(3e4)
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) {
        throw new Error("Redirect response missing location header.");
      }
      currentUrl = new URL(location, parsed.toString()).toString();
      continue;
    }
    return res;
  }
  throw new Error("Too many redirects while fetching APK asset.");
}
async function streamLatestApkDownload(configuredRepo, res) {
  const { publicMeta, asset } = await fetchReleaseInternal(configuredRepo, false);
  if (!publicMeta.available || !asset) {
    res.setHeader("Cache-Control", "no-store");
    res.status(404).json({
      error: publicMeta.reason || "No official APK release is available yet."
    });
    return;
  }
  let upstream;
  try {
    upstream = await fetchGitHubAssetWithSafeRedirects(asset.downloadUrl);
  } catch {
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({
      error: "Unable to stream the APK from GitHub Releases right now. Please retry."
    });
    return;
  }
  if (!upstream.ok || !upstream.body) {
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({
      error: "GitHub Releases did not return a valid APK stream."
    });
    return;
  }
  const upstreamLength = upstream.headers.get("content-length");
  const finalSize = upstreamLength && Number(upstreamLength) > 0 ? Number(upstreamLength) : asset.sizeBytes > 0 ? asset.sizeBytes : null;
  res.setHeader("Content-Type", "application/vnd.android.package-archive");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${sanitizeApkFilename(asset.name)}"`
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  if (publicMeta.version) {
    res.setHeader("X-App-Version", publicMeta.version);
  }
  if (finalSize) {
    res.setHeader("Content-Length", String(finalSize));
  }
  const nodeStream = Readable.fromWeb(
    upstream.body
  );
  nodeStream.on("error", () => {
    if (!res.headersSent) {
      res.status(502).end();
    } else {
      res.end();
    }
  });
  nodeStream.pipe(res);
}

// server/platformUpgradeRoutes.ts
import crypto7 from "crypto";
import fs2 from "fs";
import multer from "multer";
import path2 from "path";

// server/platformUpgradeStore.ts
import crypto6 from "crypto";

// server/searchAnalyticsStore.ts
var COMPAT_SETTINGS_KEY = "_gb_search_analytics_v1";
var MAX_COMPAT_EVENTS = 1500;
var MAX_COMPAT_KEYWORDS = 800;
function emptyCompatBlob() {
  return {
    nextKeywordId: 1,
    nextEventId: 1,
    keywords: [],
    events: []
  };
}
var cachedTableState = {
  ready: false,
  checkedAt: 0
};
async function hasSupabaseSearchTables(force = false) {
  if (!isSupabaseConfigured() || !hasSupabaseServiceRole()) return false;
  const schemaReady = await isSupabaseSchemaReady();
  if (!schemaReady) return false;
  const now = Date.now();
  if (!force && cachedTableState.ready) return true;
  if (!force && now - cachedTableState.checkedAt < 1e4) {
    return cachedTableState.ready;
  }
  cachedTableState.checkedAt = now;
  try {
    const admin = getSupabaseAdmin();
    const [kRes, eRes] = await Promise.all([
      admin.from("search_keywords").select("id").limit(1),
      admin.from("search_events").select("id").limit(1)
    ]);
    const ok = !kRes.error && !eRes.error;
    cachedTableState.ready = ok;
    return ok;
  } catch {
    cachedTableState.ready = false;
    return false;
  }
}
async function readCompatBlob() {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.from("store_settings").select("value").eq("key", COMPAT_SETTINGS_KEY).maybeSingle();
  if (error || !data?.value) return emptyCompatBlob();
  try {
    const parsed = JSON.parse(String(data.value));
    return {
      nextKeywordId: Number(parsed.nextKeywordId || 1),
      nextEventId: Number(parsed.nextEventId || 1),
      keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
      events: Array.isArray(parsed.events) ? parsed.events : []
    };
  } catch {
    return emptyCompatBlob();
  }
}
async function writeCompatBlob(blob) {
  const admin = getSupabaseAdmin();
  const trimmed = {
    nextKeywordId: blob.nextKeywordId,
    nextEventId: blob.nextEventId,
    keywords: blob.keywords.sort((a, b) => b.search_count - a.search_count || b.last_searched_at.localeCompare(a.last_searched_at)).slice(0, MAX_COMPAT_KEYWORDS),
    events: blob.events.sort((a, b) => b.searched_at.localeCompare(a.searched_at)).slice(0, MAX_COMPAT_EVENTS)
  };
  const { error } = await admin.from("store_settings").upsert(
    {
      key: COMPAT_SETTINGS_KEY,
      value: JSON.stringify(trimmed),
      updated_at: (/* @__PURE__ */ new Date()).toISOString()
    },
    { onConflict: "key" }
  );
  if (error) {
    throw new Error(error.message || "Unable to save search analytics data.");
  }
}
var recentTrackKeys = /* @__PURE__ */ new Map();
function shouldThrottleSearchTrack(dedupeKey) {
  const now = Date.now();
  if (recentTrackKeys.size > 2e3) {
    for (const [k, ts] of recentTrackKeys.entries()) {
      if (now - ts > 15e3) recentTrackKeys.delete(k);
    }
  }
  const prev = recentTrackKeys.get(dedupeKey);
  if (prev && now - prev < 4e3) {
    return true;
  }
  recentTrackKeys.set(dedupeKey, now);
  return false;
}
async function recordSearchAnalytics(input) {
  const keyword = cleanSearchKeyword(input.keyword);
  const keywordNorm = normalizeSearchText(keyword);
  if (!keywordNorm || keywordNorm.length < 1) return;
  const resultCount = Math.max(0, Math.floor(Number(input.resultCount) || 0));
  const status = resultCount > 0 ? "Product Found" : "No Product Found";
  const categoryName = cleanSearchKeyword(input.categoryName || "").slice(0, 120);
  const topProductId = input.topProductId && Number.isInteger(input.topProductId) && input.topProductId > 0 ? input.topProductId : null;
  const topProductName = cleanSearchKeyword(input.topProductName || "").slice(0, 160);
  if (isSupabaseConfigured() && hasSupabaseServiceRole() && await isSupabaseSchemaReady()) {
    if (await hasSupabaseSearchTables()) {
      const admin = getSupabaseAdmin();
      const { error: rpcError } = await admin.rpc("record_geniebazar_search", {
        p_keyword: keyword,
        p_keyword_normalized: keywordNorm,
        p_result_count: resultCount,
        p_status: status,
        p_category_name: categoryName,
        p_top_product_id: topProductId,
        p_top_product_name: topProductName
      });
      if (!rpcError) return;
      const now3 = (/* @__PURE__ */ new Date()).toISOString();
      const { data: existing2 } = await admin.from("search_keywords").select("id, search_count, category_name, top_product_id, top_product_name").eq("keyword_normalized", keywordNorm).maybeSingle();
      if (existing2) {
        await admin.from("search_keywords").update({
          keyword,
          search_count: Number(existing2.search_count || 0) + 1,
          last_result_count: resultCount,
          status,
          category_name: categoryName || String(existing2.category_name || ""),
          top_product_id: topProductId ?? (existing2.top_product_id ? Number(existing2.top_product_id) : null),
          top_product_name: topProductName || String(existing2.top_product_name || ""),
          last_searched_at: now3
        }).eq("id", existing2.id);
      } else {
        await admin.from("search_keywords").insert({
          keyword,
          keyword_normalized: keywordNorm,
          search_count: 1,
          last_result_count: resultCount,
          status,
          category_name: categoryName,
          top_product_id: topProductId,
          top_product_name: topProductName,
          first_searched_at: now3,
          last_searched_at: now3
        });
      }
      await admin.from("search_events").insert({
        keyword,
        keyword_normalized: keywordNorm,
        result_count: resultCount,
        status,
        category_name: categoryName,
        top_product_id: topProductId,
        top_product_name: topProductName,
        searched_at: now3
      });
      return;
    }
    const blob = await readCompatBlob();
    const now2 = (/* @__PURE__ */ new Date()).toISOString();
    const existing = blob.keywords.find((k) => k.keyword_normalized === keywordNorm);
    if (existing) {
      existing.keyword = keyword;
      existing.search_count += 1;
      existing.last_result_count = resultCount;
      existing.status = status;
      if (categoryName) existing.category_name = categoryName;
      if (topProductId) existing.top_product_id = topProductId;
      if (topProductName) existing.top_product_name = topProductName;
      existing.last_searched_at = now2;
    } else {
      blob.keywords.push({
        id: blob.nextKeywordId++,
        keyword,
        keyword_normalized: keywordNorm,
        search_count: 1,
        last_result_count: resultCount,
        status,
        category_name: categoryName,
        top_product_id: topProductId,
        top_product_name: topProductName,
        first_searched_at: now2,
        last_searched_at: now2
      });
    }
    blob.events.push({
      id: blob.nextEventId++,
      keyword,
      keyword_normalized: keywordNorm,
      result_count: resultCount,
      status,
      category_name: categoryName,
      top_product_id: topProductId,
      top_product_name: topProductName,
      searched_at: now2
    });
    await writeCompatBlob(blob);
    return;
  }
  const db2 = getDb();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const tx = db2.transaction(() => {
    db2.prepare(
      `INSERT INTO search_keywords (
         keyword, keyword_normalized, search_count, last_result_count,
         status, category_name, top_product_id, top_product_name,
         first_searched_at, last_searched_at
       ) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(keyword_normalized) DO UPDATE SET
         keyword = excluded.keyword,
         search_count = search_keywords.search_count + 1,
         last_result_count = excluded.last_result_count,
         status = excluded.status,
         category_name = CASE WHEN excluded.category_name != '' THEN excluded.category_name ELSE search_keywords.category_name END,
         top_product_id = COALESCE(excluded.top_product_id, search_keywords.top_product_id),
         top_product_name = CASE WHEN excluded.top_product_name != '' THEN excluded.top_product_name ELSE search_keywords.top_product_name END,
         last_searched_at = excluded.last_searched_at`
    ).run(
      keyword,
      keywordNorm,
      resultCount,
      status,
      categoryName,
      topProductId,
      topProductName,
      now,
      now
    );
    db2.prepare(
      `INSERT INTO search_events (
         keyword, keyword_normalized, result_count, status,
         category_name, top_product_id, top_product_name, searched_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      keyword,
      keywordNorm,
      resultCount,
      status,
      categoryName,
      topProductId,
      topProductName,
      now
    );
  });
  tx();
}
function parseDateBound(raw, endOfDay) {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) return null;
  const iso = endOfDay ? `${raw.trim()}T23:59:59.999Z` : `${raw.trim()}T00:00:00.000Z`;
  const ts = Date.parse(iso);
  return Number.isFinite(ts) ? ts : null;
}
function buildAnalyticsPayload(rawKeywords, rawEvents, filter, storageReady, storageMode) {
  const fromTs = parseDateBound(filter.from, false);
  const toTs = parseDateBound(filter.to, true);
  const qNorm = normalizeSearchText(filter.q || "");
  const statusFilter = filter.status === "Product Found" || filter.status === "No Product Found" ? filter.status : "";
  const filteredEvents = rawEvents.filter((ev) => {
    const ts = Date.parse(ev.searched_at);
    if (fromTs !== null && Number.isFinite(ts) && ts < fromTs) return false;
    if (toTs !== null && Number.isFinite(ts) && ts > toTs) return false;
    if (statusFilter && ev.status !== statusFilter) return false;
    if (qNorm) {
      const hay = normalizeSearchText(
        `${ev.keyword} ${ev.category_name} ${ev.top_product_name}`
      );
      if (!hay.includes(qNorm)) return false;
    }
    return true;
  }).sort((a, b) => b.searched_at.localeCompare(a.searched_at));
  const useEventDerivedCounts = fromTs !== null || toTs !== null;
  const rawKeywordIdByNorm = /* @__PURE__ */ new Map();
  for (const k of rawKeywords) {
    rawKeywordIdByNorm.set(k.keyword_normalized, k.id);
  }
  let keywordsPool;
  if (useEventDerivedCounts) {
    const grouped = /* @__PURE__ */ new Map();
    let missingIdCounter = -1;
    for (const ev of filteredEvents) {
      const prev = grouped.get(ev.keyword_normalized);
      if (!prev) {
        grouped.set(ev.keyword_normalized, {
          id: rawKeywordIdByNorm.get(ev.keyword_normalized) ?? missingIdCounter--,
          keyword: ev.keyword,
          keyword_normalized: ev.keyword_normalized,
          search_count: 1,
          last_result_count: ev.result_count,
          status: ev.status,
          category_name: ev.category_name,
          top_product_id: ev.top_product_id,
          top_product_name: ev.top_product_name,
          first_searched_at: ev.searched_at,
          last_searched_at: ev.searched_at
        });
      } else {
        prev.search_count += 1;
        if (ev.searched_at > prev.last_searched_at) {
          prev.last_searched_at = ev.searched_at;
          prev.last_result_count = ev.result_count;
          prev.status = ev.status;
          prev.keyword = ev.keyword;
        }
        if (ev.searched_at < prev.first_searched_at) {
          prev.first_searched_at = ev.searched_at;
        }
        if (!prev.category_name && ev.category_name) {
          prev.category_name = ev.category_name;
        }
        if (!prev.top_product_name && ev.top_product_name) {
          prev.top_product_name = ev.top_product_name;
          prev.top_product_id = ev.top_product_id;
        }
      }
    }
    keywordsPool = Array.from(grouped.values());
  } else {
    keywordsPool = rawKeywords.filter((k) => {
      if (statusFilter && k.status !== statusFilter) return false;
      if (qNorm) {
        const hay = normalizeSearchText(
          `${k.keyword} ${k.category_name} ${k.top_product_name}`
        );
        if (!hay.includes(qNorm)) return false;
      }
      return true;
    });
  }
  const totalSearches = useEventDerivedCounts ? filteredEvents.length : keywordsPool.reduce((sum, k) => sum + Number(k.search_count || 0), 0);
  const successfulSearches = useEventDerivedCounts ? filteredEvents.filter((e) => e.status === "Product Found").length : keywordsPool.filter((k) => k.status === "Product Found").reduce((sum, k) => sum + Number(k.search_count || 0), 0);
  const noResultSearches = Math.max(0, totalSearches - successfulSearches);
  const uniqueKeywords = keywordsPool.length;
  const successRate = totalSearches > 0 ? Math.round(successfulSearches / totalSearches * 100) : 0;
  const popularKeywords = [...keywordsPool].sort(
    (a, b) => b.search_count - a.search_count || b.last_searched_at.localeCompare(a.last_searched_at)
  ).slice(0, 100);
  const noResultKeywords = [...keywordsPool].filter((k) => k.status === "No Product Found").sort(
    (a, b) => b.search_count - a.search_count || b.last_searched_at.localeCompare(a.last_searched_at)
  ).slice(0, 100);
  const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1e3;
  const recentMap = /* @__PURE__ */ new Map();
  for (const ev of rawEvents) {
    const ts = Date.parse(ev.searched_at);
    if (!Number.isFinite(ts) || ts < sevenDaysAgoMs) continue;
    const prev = recentMap.get(ev.keyword_normalized);
    if (!prev) {
      recentMap.set(ev.keyword_normalized, {
        keyword: ev.keyword,
        count: 1,
        status: ev.status,
        category_name: ev.category_name,
        last_searched_at: ev.searched_at
      });
    } else {
      prev.count += 1;
      if (ev.searched_at > prev.last_searched_at) {
        prev.last_searched_at = ev.searched_at;
        prev.status = ev.status;
        if (ev.category_name) prev.category_name = ev.category_name;
      }
    }
  }
  const kwTotalMap = /* @__PURE__ */ new Map();
  for (const k of rawKeywords) {
    kwTotalMap.set(k.keyword_normalized, k.search_count);
  }
  const trendingSearches = Array.from(recentMap.entries()).map(([norm, info]) => ({
    keyword: info.keyword,
    keyword_normalized: norm,
    recent_count: info.count,
    total_count: kwTotalMap.get(norm) || info.count,
    status: info.status,
    category_name: info.category_name,
    last_searched_at: info.last_searched_at
  })).sort((a, b) => b.recent_count - a.recent_count || b.last_searched_at.localeCompare(a.last_searched_at)).slice(0, 12);
  const prodMap = /* @__PURE__ */ new Map();
  for (const k of keywordsPool) {
    if (!k.top_product_name) continue;
    const key = `${k.top_product_id ?? "x"}:${normalizeSearchText(k.top_product_name)}`;
    const prev = prodMap.get(key);
    if (!prev) {
      prodMap.set(key, {
        product_id: k.top_product_id,
        product_name: k.top_product_name,
        category_name: k.category_name,
        search_count: k.search_count
      });
    } else {
      prev.search_count += k.search_count;
    }
  }
  const topProducts = Array.from(prodMap.values()).sort((a, b) => b.search_count - a.search_count).slice(0, 12);
  const catMap = /* @__PURE__ */ new Map();
  for (const k of keywordsPool) {
    if (!k.category_name) continue;
    const norm = normalizeSearchText(k.category_name);
    const prev = catMap.get(norm);
    if (!prev) {
      catMap.set(norm, {
        category_name: k.category_name,
        search_count: k.search_count,
        unique_keywords: 1
      });
    } else {
      prev.search_count += k.search_count;
      prev.unique_keywords += 1;
    }
  }
  const topCategories = Array.from(catMap.values()).sort((a, b) => b.search_count - a.search_count).slice(0, 12);
  return {
    storageReady,
    storageMode,
    summary: {
      total_searches: totalSearches,
      successful_searches: successfulSearches,
      no_result_searches: noResultSearches,
      unique_keywords: uniqueKeywords,
      success_rate: successRate
    },
    popular_keywords: popularKeywords,
    no_result_keywords: noResultKeywords,
    trending_searches: trendingSearches,
    top_products: topProducts,
    top_categories: topCategories,
    events: filteredEvents.slice(0, 300)
  };
}
async function getAdminSearchAnalytics(filter = {}) {
  if (isSupabaseConfigured() && hasSupabaseServiceRole() && await isSupabaseSchemaReady()) {
    if (await hasSupabaseSearchTables()) {
      const admin = getSupabaseAdmin();
      const [kwRes, evRes] = await Promise.all([
        admin.from("search_keywords").select("*").order("search_count", { ascending: false }).limit(1e3),
        admin.from("search_events").select("*").order("searched_at", { ascending: false }).limit(2e3)
      ]);
      if (!kwRes.error && !evRes.error) {
        const keywords2 = (kwRes.data || []).map((r) => ({
          id: Number(r.id),
          keyword: String(r.keyword || ""),
          keyword_normalized: String(r.keyword_normalized || ""),
          search_count: Number(r.search_count || 0),
          last_result_count: Number(r.last_result_count || 0),
          status: r.status === "Product Found" ? "Product Found" : "No Product Found",
          category_name: String(r.category_name || ""),
          top_product_id: r.top_product_id ? Number(r.top_product_id) : null,
          top_product_name: String(r.top_product_name || ""),
          first_searched_at: String(r.first_searched_at || ""),
          last_searched_at: String(r.last_searched_at || "")
        }));
        const events2 = (evRes.data || []).map((r) => ({
          id: Number(r.id),
          keyword: String(r.keyword || ""),
          keyword_normalized: String(r.keyword_normalized || ""),
          result_count: Number(r.result_count || 0),
          status: r.status === "Product Found" ? "Product Found" : "No Product Found",
          category_name: String(r.category_name || ""),
          top_product_id: r.top_product_id ? Number(r.top_product_id) : null,
          top_product_name: String(r.top_product_name || ""),
          searched_at: String(r.searched_at || "")
        }));
        return buildAnalyticsPayload(keywords2, events2, filter, true, "supabase-tables");
      }
      cachedTableState = { ready: false, checkedAt: Date.now() };
    }
    const blob = await readCompatBlob();
    return buildAnalyticsPayload(
      blob.keywords,
      blob.events,
      filter,
      false,
      "supabase-compat"
    );
  }
  const db2 = getDb();
  const kwRows = db2.prepare("SELECT * FROM search_keywords ORDER BY search_count DESC LIMIT 1000").all();
  const evRows = db2.prepare("SELECT * FROM search_events ORDER BY searched_at DESC LIMIT 2000").all();
  const keywords = kwRows.map((r) => ({
    id: Number(r.id),
    keyword: String(r.keyword || ""),
    keyword_normalized: String(r.keyword_normalized || ""),
    search_count: Number(r.search_count || 0),
    last_result_count: Number(r.last_result_count || 0),
    status: r.status === "Product Found" ? "Product Found" : "No Product Found",
    category_name: String(r.category_name || ""),
    top_product_id: r.top_product_id ? Number(r.top_product_id) : null,
    top_product_name: String(r.top_product_name || ""),
    first_searched_at: String(r.first_searched_at || ""),
    last_searched_at: String(r.last_searched_at || "")
  }));
  const events = evRows.map((r) => ({
    id: Number(r.id),
    keyword: String(r.keyword || ""),
    keyword_normalized: String(r.keyword_normalized || ""),
    result_count: Number(r.result_count || 0),
    status: r.status === "Product Found" ? "Product Found" : "No Product Found",
    category_name: String(r.category_name || ""),
    top_product_id: r.top_product_id ? Number(r.top_product_id) : null,
    top_product_name: String(r.top_product_name || ""),
    searched_at: String(r.searched_at || "")
  }));
  return buildAnalyticsPayload(keywords, events, filter, true, "sqlite");
}
async function deleteSearchKeywordById(id) {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Invalid search keyword ID.");
  }
  if (isSupabaseConfigured() && hasSupabaseServiceRole() && await isSupabaseSchemaReady()) {
    if (await hasSupabaseSearchTables()) {
      const admin = getSupabaseAdmin();
      const { data: row2, error: fetchErr } = await admin.from("search_keywords").select("keyword_normalized").eq("id", id).maybeSingle();
      if (fetchErr) throw new Error(fetchErr.message || "Could not locate search keyword.");
      const { error: delKwErr } = await admin.from("search_keywords").delete().eq("id", id);
      if (delKwErr) throw new Error(delKwErr.message || "Could not delete search keyword.");
      if (row2?.keyword_normalized) {
        const { error: delEvErr } = await admin.from("search_events").delete().eq("keyword_normalized", row2.keyword_normalized);
        if (delEvErr) throw new Error(delEvErr.message || "Could not delete related search history.");
      }
      return;
    }
    const blob = await readCompatBlob();
    const target = blob.keywords.find((k) => k.id === id);
    blob.keywords = blob.keywords.filter((k) => k.id !== id);
    if (target) {
      blob.events = blob.events.filter(
        (e) => e.keyword_normalized !== target.keyword_normalized
      );
    }
    await writeCompatBlob(blob);
    return;
  }
  const db2 = getDb();
  const row = db2.prepare("SELECT keyword_normalized FROM search_keywords WHERE id = ?").get(id);
  db2.prepare("DELETE FROM search_keywords WHERE id = ?").run(id);
  if (row?.keyword_normalized) {
    db2.prepare("DELETE FROM search_events WHERE keyword_normalized = ?").run(
      row.keyword_normalized
    );
  }
}
async function deleteSearchEventById(id) {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Invalid search event ID.");
  }
  if (isSupabaseConfigured() && hasSupabaseServiceRole() && await isSupabaseSchemaReady()) {
    if (await hasSupabaseSearchTables()) {
      const admin = getSupabaseAdmin();
      await admin.from("search_events").delete().eq("id", id);
      return;
    }
    const blob = await readCompatBlob();
    blob.events = blob.events.filter((e) => e.id !== id);
    await writeCompatBlob(blob);
    return;
  }
  const db2 = getDb();
  db2.prepare("DELETE FROM search_events WHERE id = ?").run(id);
}
async function clearAllSearchAnalytics(mode) {
  if (isSupabaseConfigured() && hasSupabaseServiceRole() && await isSupabaseSchemaReady()) {
    if (await hasSupabaseSearchTables()) {
      const admin = getSupabaseAdmin();
      if (mode === "no-result") {
        const [kErr, eErr] = await Promise.all([
          admin.from("search_keywords").delete().eq("status", "No Product Found"),
          admin.from("search_events").delete().eq("status", "No Product Found")
        ]);
        if (kErr.error || eErr.error) {
          throw new Error(kErr.error?.message || eErr.error?.message || "Could not clear no-result searches.");
        }
      } else {
        const [eErr, kErr] = await Promise.all([
          admin.from("search_events").delete().gt("id", 0),
          admin.from("search_keywords").delete().gt("id", 0)
        ]);
        if (eErr.error || kErr.error) {
          throw new Error(eErr.error?.message || kErr.error?.message || "Could not clear search analytics.");
        }
      }
      return;
    }
    const blob = await readCompatBlob();
    if (mode === "no-result") {
      blob.keywords = blob.keywords.filter((k) => k.status !== "No Product Found");
      blob.events = blob.events.filter((e) => e.status !== "No Product Found");
    } else {
      blob.keywords = [];
      blob.events = [];
    }
    await writeCompatBlob(blob);
    return;
  }
  const db2 = getDb();
  if (mode === "no-result") {
    db2.prepare("DELETE FROM search_keywords WHERE status = 'No Product Found'").run();
    db2.prepare("DELETE FROM search_events WHERE status = 'No Product Found'").run();
  } else {
    db2.prepare("DELETE FROM search_events").run();
    db2.prepare("DELETE FROM search_keywords").run();
  }
}
function safeCsvCell(value) {
  let str = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}
function buildSearchAnalyticsCsv(payload) {
  const header = [
    "Search Keyword",
    "Frequency",
    "Result Count",
    "Status",
    "Related Category",
    "Top Matched Product",
    "First Searched At",
    "Last Searched At"
  ].map(safeCsvCell).join(",");
  const lines = payload.popular_keywords.map(
    (k) => [
      k.keyword,
      k.search_count,
      k.last_result_count,
      k.status,
      k.category_name,
      k.top_product_name,
      k.first_searched_at,
      k.last_searched_at
    ].map(safeCsvCell).join(",")
  );
  return [header, ...lines].join("\r\n");
}

// server/platformUpgradeStore.ts
var STORE_KEYS = {
  wishlists: "_gb_up_wishlist_v1",
  loyalty: "_gb_up_loyalty_v1",
  reels: "_gb_up_reels_v1",
  reviews: "_gb_up_reviews_v1",
  referrals: "_gb_up_referrals_v1",
  growth: "_gb_up_growth_v1"
};
var MAX_GROWTH_EVENTS = 4e3;
var DAY_MS2 = 24 * 60 * 60 * 1e3;
var DEFAULT_LOYALTY_CONFIG = {
  enabled: true,
  earn_per_amount: 100,
  earn_points: 1,
  point_value_amount: 1,
  min_redeem_points: 50,
  max_redeem_percent: 30,
  expiry_days: 365
};
var DEFAULT_REFERRAL_CONFIG = {
  enabled: true,
  referrer_reward_points: 50,
  referred_reward_points: 25,
  min_order_amount: 500,
  max_referrals_per_customer: 50
};
function extractYouTubeId(rawUrl) {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return "";
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host === "youtu.be") {
      const seg = parsed.pathname.split("/").filter(Boolean)[0] || "";
      return /^[a-zA-Z0-9_-]{11}$/.test(seg) ? seg : "";
    }
    if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
      const v = parsed.searchParams.get("v") || "";
      if (/^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = parsed.pathname.split("/").filter(Boolean);
      const markerIdx = parts.findIndex((p) => p === "shorts" || p === "embed" || p === "live");
      if (markerIdx >= 0 && parts[markerIdx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[markerIdx + 1])) {
        return parts[markerIdx + 1];
      }
    }
  } catch {
    return "";
  }
  return "";
}
function sanitizeSafeMediaUrl(rawUrl) {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("/api/media/") && !trimmed.includes("..") && !trimmed.includes("//")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return "";
  }
  return "";
}
function isValidVideoBuffer(buf) {
  if (!buf || buf.length < 12) return false;
  if (buf.subarray(4, 8).toString("ascii") === "ftyp") return true;
  if (buf[0] === 26 && buf[1] === 69 && buf[2] === 223 && buf[3] === 163) return true;
  if (buf.subarray(0, 4).toString("ascii") === "OggS") return true;
  return false;
}
function maskNameForDisplay(fullName) {
  const clean = String(fullName || "").trim();
  if (!clean) return "Customer";
  const parts = clean.split(/\s+/);
  return parts.map((p, idx) => {
    if (idx === 0) return p;
    return `${p.charAt(0).toUpperCase()}.`;
  }).join(" ");
}
function clampText(raw, maxLen) {
  if (typeof raw !== "string") return "";
  return raw.replace(/\r\n/g, "\n").trim().slice(0, maxLen);
}
async function readStoreJson(key, fallback) {
  try {
    if (await canUseSupabase()) {
      const admin = getSupabaseAdmin();
      const { data, error } = await admin.from("store_settings").select("value").eq("key", key).maybeSingle();
      if (!error && data?.value) {
        return JSON.parse(String(data.value));
      }
      return fallback;
    }
    const row = getDb().prepare("SELECT value FROM settings WHERE key = ?").get(key);
    if (row?.value) {
      return JSON.parse(row.value);
    }
    return fallback;
  } catch {
    return fallback;
  }
}
async function writeStoreJson(key, value) {
  const serialized = JSON.stringify(value);
  if (await canUseSupabase()) {
    const admin = getSupabaseAdmin();
    const { error } = await admin.from("store_settings").upsert(
      {
        key,
        value: serialized,
        updated_at: (/* @__PURE__ */ new Date()).toISOString()
      },
      { onConflict: "key" }
    );
    if (error) {
      throw new Error(error.message || `Unable to persist ${key}.`);
    }
    return;
  }
  getDb().prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(key, serialized);
  await persistDbAfterWrite();
}
async function readWishlistBlob() {
  const blob = await readStoreJson(STORE_KEYS.wishlists, {});
  return {
    byCustomer: blob && typeof blob.byCustomer === "object" && blob.byCustomer !== null ? blob.byCustomer : {}
  };
}
function hydrateWishlistItem(rec, productMap) {
  const product = productMap.get(rec.product_id) || null;
  const savedPrice = Number(rec.saved_price || 0);
  const currentPrice = product ? Number(product.price || 0) : savedPrice;
  const priceDropped = Boolean(product && savedPrice > 0 && currentPrice < savedPrice);
  const priceDropAmount = priceDropped ? Number((savedPrice - currentPrice).toFixed(2)) : 0;
  const becameUnavailable = Boolean(
    !product || !product.is_active || rec.last_known_stock > 0 && product.stock <= 0 && product.product_type !== "external"
  );
  const backInStock = Boolean(
    product && product.is_active && rec.last_known_stock <= 0 && product.stock > 0
  );
  let alertMessage = "";
  if (!product || !product.is_active) {
    alertMessage = "This product is currently unavailable.";
  } else if (becameUnavailable) {
    alertMessage = "Out of stock since you saved it.";
  } else if (priceDropped) {
    alertMessage = `Price dropped by ${priceDropAmount.toFixed(2)}!`;
  } else if (backInStock) {
    alertMessage = "Back in stock now!";
  }
  return {
    product_id: rec.product_id,
    saved_price: savedPrice,
    last_known_stock: rec.last_known_stock,
    created_at: rec.created_at,
    product,
    price_dropped: priceDropped,
    price_drop_amount: priceDropAmount,
    became_unavailable: becameUnavailable,
    back_in_stock: backInStock,
    alert_message: alertMessage
  };
}
async function getCustomerWishlist(customerId) {
  const [blob, products] = await Promise.all([
    readWishlistBlob(),
    listProducts3(false)
  ]);
  const productMap = new Map(products.map((p) => [p.id, p]));
  const items = blob.byCustomer[String(customerId)] || [];
  return items.map((rec) => hydrateWishlistItem(rec, productMap)).sort((a, b) => b.created_at.localeCompare(a.created_at));
}
async function toggleCustomerWishlist(customerId, productId) {
  const product = await getProductById3(productId);
  if (!product) {
    throw new Error("Product not found.");
  }
  const blob = await readWishlistBlob();
  const key = String(customerId);
  const current = Array.isArray(blob.byCustomer[key]) ? blob.byCustomer[key] : [];
  const existsIdx = current.findIndex((i) => i.product_id === productId);
  let saved = false;
  if (existsIdx >= 0) {
    current.splice(existsIdx, 1);
  } else {
    current.unshift({
      product_id: product.id,
      saved_price: Number(product.price || 0),
      last_known_stock: Number(product.stock || 0),
      created_at: (/* @__PURE__ */ new Date()).toISOString()
    });
    saved = true;
    void recordGrowthEvent({
      event_type: "wishlist_add",
      product_id: product.id,
      category_name: product.category_name || "",
      visitor_id: `cust_${customerId}`,
      session_id: ""
    });
  }
  blob.byCustomer[key] = current.slice(0, 200);
  await writeStoreJson(STORE_KEYS.wishlists, blob);
  const items = await getCustomerWishlist(customerId);
  return { saved, items };
}
async function removeCustomerWishlistItem(customerId, productId) {
  const blob = await readWishlistBlob();
  const key = String(customerId);
  const current = Array.isArray(blob.byCustomer[key]) ? blob.byCustomer[key] : [];
  blob.byCustomer[key] = current.filter((i) => i.product_id !== productId);
  await writeStoreJson(STORE_KEYS.wishlists, blob);
  return getCustomerWishlist(customerId);
}
async function syncGuestWishlistToCustomer(customerId, productIds) {
  const cleanIds = Array.from(
    new Set(
      productIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)
    )
  ).slice(0, 100);
  if (cleanIds.length === 0) {
    return getCustomerWishlist(customerId);
  }
  const [blob, products] = await Promise.all([
    readWishlistBlob(),
    listProducts3(true)
  ]);
  const productMap = new Map(products.map((p) => [p.id, p]));
  const key = String(customerId);
  const current = Array.isArray(blob.byCustomer[key]) ? blob.byCustomer[key] : [];
  const existingSet = new Set(current.map((i) => i.product_id));
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  for (const pid of cleanIds) {
    if (existingSet.has(pid)) continue;
    const prod = productMap.get(pid);
    if (!prod) continue;
    current.push({
      product_id: prod.id,
      saved_price: Number(prod.price || 0),
      last_known_stock: Number(prod.stock || 0),
      created_at: nowIso
    });
    existingSet.add(pid);
  }
  blob.byCustomer[key] = current.slice(0, 200);
  await writeStoreJson(STORE_KEYS.wishlists, blob);
  return getCustomerWishlist(customerId);
}
async function getAdminWishlistAnalytics() {
  const [blob, products] = await Promise.all([
    readWishlistBlob(),
    listProducts3(false)
  ]);
  const productMap = new Map(products.map((p) => [p.id, p]));
  const counts = /* @__PURE__ */ new Map();
  let totalSaves = 0;
  for (const list of Object.values(blob.byCustomer)) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      totalSaves += 1;
      counts.set(item.product_id, (counts.get(item.product_id) || 0) + 1);
    }
  }
  const items = Array.from(counts.entries()).map(([pid, count]) => {
    const p = productMap.get(pid);
    return {
      product_id: pid,
      product_name: p?.name || `Product #${pid}`,
      category_name: p?.category_name || "General",
      image_url: p?.images?.[0] || "",
      current_price: Number(p?.price || 0),
      stock: Number(p?.stock || 0),
      wishlist_count: count
    };
  }).sort((a, b) => b.wishlist_count - a.wishlist_count);
  return { total_saves: totalSaves, items };
}
async function readLoyaltyBlob() {
  const raw = await readStoreJson(STORE_KEYS.loyalty, {});
  return {
    config: {
      ...DEFAULT_LOYALTY_CONFIG,
      ...raw.config || {}
    },
    nextTxId: Number(raw.nextTxId || 1),
    accounts: raw.accounts && typeof raw.accounts === "object" ? raw.accounts : {},
    transactions: Array.isArray(raw.transactions) ? raw.transactions : []
  };
}
function sanitizeLoyaltyConfig(input) {
  const num = (v, fallback, min, max) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };
  return {
    enabled: input.enabled !== void 0 ? Boolean(input.enabled) : DEFAULT_LOYALTY_CONFIG.enabled,
    earn_per_amount: Math.round(num(input.earn_per_amount, 100, 1, 1e5)),
    earn_points: Math.round(num(input.earn_points, 1, 0, 1e4)),
    point_value_amount: Number(num(input.point_value_amount, 1, 0.01, 1e3).toFixed(2)),
    min_redeem_points: Math.round(num(input.min_redeem_points, 50, 1, 1e5)),
    max_redeem_percent: Math.round(num(input.max_redeem_percent, 30, 1, 100)),
    expiry_days: Math.round(num(input.expiry_days, 365, 0, 3650))
  };
}
function applyLoyaltyLedgerEntry(blob, input) {
  if (!input.idempotency_key) {
    throw new Error("Missing idempotency key for loyalty entry.");
  }
  const existing = blob.transactions.find((t) => t.idempotency_key === input.idempotency_key);
  if (existing) {
    return { applied: false, transaction: existing };
  }
  const pts = Math.round(input.points);
  if (pts === 0) {
    return { applied: false, transaction: null };
  }
  const key = String(input.customer_id);
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const acc = blob.accounts[key] || {
    customer_id: input.customer_id,
    customer_label: input.customer_label || `Customer #${input.customer_id}`,
    balance_points: 0,
    lifetime_earned: 0,
    lifetime_redeemed: 0,
    updated_at: nowIso
  };
  if (input.customer_label) acc.customer_label = input.customer_label;
  const nextBalance = acc.balance_points + pts;
  if (nextBalance < 0) {
    if (input.tx_type === "redeem") {
      throw new Error("Insufficient GENIE REWARDS points balance.");
    }
    acc.balance_points = 0;
  } else {
    acc.balance_points = nextBalance;
  }
  if (pts > 0 && (input.tx_type === "earn" || input.tx_type === "referral" || input.tx_type === "adjust")) {
    acc.lifetime_earned += pts;
  }
  if (pts < 0 && input.tx_type === "redeem") {
    acc.lifetime_redeemed += Math.abs(pts);
  }
  acc.updated_at = nowIso;
  blob.accounts[key] = acc;
  const tx = {
    id: blob.nextTxId++,
    customer_id: input.customer_id,
    tx_type: input.tx_type,
    points: pts,
    order_id: input.order_id ?? null,
    order_code: input.order_code || "",
    note: clampText(input.note, 220),
    expires_at: input.expires_at ?? null,
    idempotency_key: input.idempotency_key,
    created_at: nowIso
  };
  blob.transactions.unshift(tx);
  if (blob.transactions.length > 5e3) {
    blob.transactions = blob.transactions.slice(0, 5e3);
  }
  return { applied: true, transaction: tx };
}
async function getCustomerLoyaltySummary(customerId) {
  const blob = await readLoyaltyBlob();
  const acc = blob.accounts[String(customerId)];
  const now = Date.now();
  const soon = now + 30 * DAY_MS2;
  const txs = blob.transactions.filter((t) => t.customer_id === customerId).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 50);
  const expiringSoon = txs.filter(
    (t) => t.points > 0 && t.expires_at && new Date(t.expires_at).getTime() > now && new Date(t.expires_at).getTime() <= soon
  ).reduce((sum, t) => sum + t.points, 0);
  const balance = acc ? Math.max(0, acc.balance_points) : 0;
  return {
    config: blob.config,
    balance_points: balance,
    redeemable_value: Number((balance * blob.config.point_value_amount).toFixed(2)),
    lifetime_earned: acc ? acc.lifetime_earned : 0,
    lifetime_redeemed: acc ? acc.lifetime_redeemed : 0,
    expiring_soon_points: expiringSoon,
    transactions: txs
  };
}
async function previewPointsRedemption(customerId, pointsRequested, subtotal) {
  const blob = await readLoyaltyBlob();
  const cfg = blob.config;
  if (!cfg.enabled) {
    return { eligible: false, usable_points: 0, discount_amount: 0, reason: "Rewards program is currently paused." };
  }
  const balance = blob.accounts[String(customerId)]?.balance_points || 0;
  const reqPts = Math.floor(Number(pointsRequested) || 0);
  if (reqPts <= 0) {
    return { eligible: false, usable_points: 0, discount_amount: 0 };
  }
  if (reqPts < cfg.min_redeem_points) {
    return {
      eligible: false,
      usable_points: 0,
      discount_amount: 0,
      reason: `Minimum ${cfg.min_redeem_points} points required to redeem.`
    };
  }
  if (reqPts > balance) {
    return {
      eligible: false,
      usable_points: 0,
      discount_amount: 0,
      reason: "Requested points exceed your available balance."
    };
  }
  const maxDiscount = Number((Math.max(0, subtotal) * cfg.max_redeem_percent / 100).toFixed(2));
  const rawDiscount = Number((reqPts * cfg.point_value_amount).toFixed(2));
  const discount = Math.min(rawDiscount, maxDiscount, Math.max(0, subtotal));
  const usablePoints = Math.min(reqPts, Math.floor(discount / cfg.point_value_amount));
  const finalDiscount = Number((usablePoints * cfg.point_value_amount).toFixed(2));
  if (usablePoints < cfg.min_redeem_points) {
    return {
      eligible: false,
      usable_points: 0,
      discount_amount: 0,
      reason: `Order subtotal allows up to ${usablePoints} points (minimum is ${cfg.min_redeem_points}).`
    };
  }
  return {
    eligible: true,
    usable_points: usablePoints,
    discount_amount: finalDiscount
  };
}
async function commitOrderPointsRedemption(customer, order, usablePoints, discountAmount) {
  if (usablePoints <= 0 || discountAmount <= 0) return;
  const blob = await readLoyaltyBlob();
  applyLoyaltyLedgerEntry(blob, {
    customer_id: customer.id,
    customer_label: `${customer.full_name} (${customer.email})`,
    tx_type: "redeem",
    points: -Math.abs(usablePoints),
    order_id: order.id,
    order_code: order.order_code,
    note: `Redeemed for order ${order.order_code} (-${discountAmount.toFixed(2)})`,
    idempotency_key: `redeem:order:${order.id}`
  });
  await writeStoreJson(STORE_KEYS.loyalty, blob);
}
async function resolveRegisteredCustomerForOrder(order) {
  const { registeredCustomers } = await getAdminRegisteredCustomersAndSubscribers();
  const orderPhoneNorm = normalizePhone(order.customer_phone || "");
  for (const rc of registeredCustomers) {
    const orders = await listOrdersForCustomer(rc);
    if (orders.some((o) => o.id === order.id)) {
      return rc;
    }
  }
  if (orderPhoneNorm.length >= 6) {
    const byPhone = registeredCustomers.find(
      (rc) => normalizePhone(rc.phone || "") === orderPhoneNorm
    );
    if (byPhone) return byPhone;
  }
  return null;
}
async function handleOrderStatusSideEffects(order) {
  try {
    if (order.status === "Delivered") {
      const loyaltyBlob = await readLoyaltyBlob();
      const ownerCustomer = await resolveRegisteredCustomerForOrder(order);
      if (ownerCustomer && loyaltyBlob.config.enabled && loyaltyBlob.config.earn_points > 0) {
        const earned = Math.floor(
          Math.max(0, order.subtotal) / loyaltyBlob.config.earn_per_amount * loyaltyBlob.config.earn_points
        );
        if (earned > 0) {
          const expiresAt = loyaltyBlob.config.expiry_days > 0 ? new Date(Date.now() + loyaltyBlob.config.expiry_days * DAY_MS2).toISOString() : null;
          const res = applyLoyaltyLedgerEntry(loyaltyBlob, {
            customer_id: ownerCustomer.id,
            customer_label: `${ownerCustomer.full_name} (${ownerCustomer.email})`,
            tx_type: "earn",
            points: earned,
            order_id: order.id,
            order_code: order.order_code,
            note: `Earned from delivered order ${order.order_code}`,
            idempotency_key: `earn:order:${order.id}`,
            expires_at: expiresAt
          });
          if (res.applied) {
            await writeStoreJson(STORE_KEYS.loyalty, loyaltyBlob);
          }
        }
      }
      await processReferralRewardOnOrderDelivered(order);
    } else if (order.status === "Cancelled") {
      const loyaltyBlob = await readLoyaltyBlob();
      const earnTx = loyaltyBlob.transactions.find(
        (t) => t.idempotency_key === `earn:order:${order.id}` && t.points > 0
      );
      if (earnTx) {
        const res = applyLoyaltyLedgerEntry(loyaltyBlob, {
          customer_id: earnTx.customer_id,
          tx_type: "revoke",
          points: -earnTx.points,
          order_id: order.id,
          order_code: order.order_code,
          note: `Reversed points for cancelled order ${order.order_code}`,
          idempotency_key: `revoke:order:${order.id}`
        });
        if (res.applied) {
          await writeStoreJson(STORE_KEYS.loyalty, loyaltyBlob);
        }
      }
      const refBlob = await readReferralBlob();
      let refChanged = false;
      for (const ref of refBlob.referrals) {
        if (ref.qualifying_order_id === order.id && ref.status === "pending") {
          ref.status = "voided";
          refChanged = true;
        }
      }
      if (refChanged) {
        await writeStoreJson(STORE_KEYS.referrals, refBlob);
      }
    }
  } catch (err) {
    console.warn("[UpgradeSideEffects] Non-fatal order status hook warning:", err);
  }
}
async function updateLoyaltyConfig(input) {
  const blob = await readLoyaltyBlob();
  blob.config = sanitizeLoyaltyConfig({ ...blob.config, ...input });
  await writeStoreJson(STORE_KEYS.loyalty, blob);
  return blob.config;
}
async function adminAdjustCustomerPoints(input) {
  const pts = Math.round(Number(input.points));
  if (!Number.isFinite(pts) || pts === 0 || Math.abs(pts) > 1e5) {
    throw new Error("Adjustment points must be a non-zero integer within \xB1100,000.");
  }
  const blob = await readLoyaltyBlob();
  applyLoyaltyLedgerEntry(blob, {
    customer_id: input.customer_id,
    tx_type: "adjust",
    points: pts,
    note: clampText(input.note, 200) || "Admin manual adjustment",
    idempotency_key: `admin:adjust:${input.customer_id}:${crypto6.randomUUID()}`
  });
  await writeStoreJson(STORE_KEYS.loyalty, blob);
  return getCustomerLoyaltySummary(input.customer_id);
}
async function readReelsBlob() {
  const raw = await readStoreJson(STORE_KEYS.reels, {});
  return {
    nextId: Number(raw.nextId || 1),
    reels: Array.isArray(raw.reels) ? raw.reels : [],
    likesByReel: raw.likesByReel && typeof raw.likesByReel === "object" ? raw.likesByReel : {}
  };
}
async function listShoppingReels(publishedOnly = true, viewerKey = "") {
  const [blob, products] = await Promise.all([
    readReelsBlob(),
    listProducts3(publishedOnly)
  ]);
  const productMap = new Map(products.map((p) => [p.id, p]));
  return blob.reels.filter((r) => publishedOnly ? r.is_published : true).sort((a, b) => a.sort_order - b.sort_order || b.id - a.id).map((r) => {
    const likes = blob.likesByReel[String(r.id)] || [];
    return {
      ...r,
      likes_count: likes.length,
      liked_by_me: Boolean(viewerKey && likes.includes(viewerKey)),
      product: r.product_id ? productMap.get(r.product_id) || null : null
    };
  });
}
async function createShoppingReel(input) {
  const title = clampText(input.title, 120);
  if (title.length < 2) throw new Error("Reel title is required.");
  const sourceType = input.source_type === "youtube" ? "youtube" : "upload";
  let videoUrl = "";
  let youtubeId = "";
  let thumbnailUrl = sanitizeSafeMediaUrl(input.thumbnail_url || "");
  if (sourceType === "youtube") {
    youtubeId = extractYouTubeId(input.video_url);
    if (!youtubeId) {
      throw new Error("Please enter a valid YouTube video or YouTube Shorts link.");
    }
    videoUrl = `https://www.youtube.com/watch?v=${youtubeId}`;
    if (!thumbnailUrl) {
      thumbnailUrl = `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;
    }
  } else {
    videoUrl = sanitizeSafeMediaUrl(input.video_url);
    if (!videoUrl) {
      throw new Error("Please upload a valid MP4/WebM video or provide a valid https:// video URL.");
    }
  }
  let productId = null;
  if (input.product_id !== null && input.product_id !== void 0 && Number(input.product_id) > 0) {
    const product = await getProductById3(Number(input.product_id));
    if (!product) throw new Error("Linked product does not exist in your store.");
    productId = product.id;
  }
  const blob = await readReelsBlob();
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const reel = {
    id: blob.nextId++,
    title,
    description: clampText(input.description, 400),
    source_type: sourceType,
    video_url: videoUrl,
    youtube_id: youtubeId,
    thumbnail_url: thumbnailUrl,
    product_id: productId,
    likes_count: 0,
    shares_count: 0,
    sort_order: Number.isFinite(Number(input.sort_order)) ? Number(input.sort_order) : blob.reels.length,
    is_published: input.is_published !== false,
    created_at: nowIso,
    updated_at: nowIso
  };
  blob.reels.push(reel);
  await writeStoreJson(STORE_KEYS.reels, blob);
  return reel;
}
async function updateShoppingReel(id, input) {
  const blob = await readReelsBlob();
  const reel = blob.reels.find((r) => r.id === id);
  if (!reel) throw new Error("Reel not found.");
  if (input.title !== void 0) {
    const t = clampText(input.title, 120);
    if (t.length < 2) throw new Error("Reel title is required.");
    reel.title = t;
  }
  if (input.description !== void 0) {
    reel.description = clampText(input.description, 400);
  }
  if (input.source_type !== void 0 || input.video_url !== void 0) {
    const nextType = (input.source_type ?? reel.source_type) === "youtube" ? "youtube" : "upload";
    const nextRawUrl = input.video_url ?? reel.video_url;
    if (nextType === "youtube") {
      const yt = extractYouTubeId(nextRawUrl);
      if (!yt) throw new Error("Please enter a valid YouTube link.");
      reel.source_type = "youtube";
      reel.youtube_id = yt;
      reel.video_url = `https://www.youtube.com/watch?v=${yt}`;
      if (!input.thumbnail_url && !reel.thumbnail_url) {
        reel.thumbnail_url = `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`;
      }
    } else {
      const safe = sanitizeSafeMediaUrl(nextRawUrl);
      if (!safe) throw new Error("Please provide a valid video URL.");
      reel.source_type = "upload";
      reel.youtube_id = "";
      reel.video_url = safe;
    }
  }
  if (input.thumbnail_url !== void 0) {
    reel.thumbnail_url = sanitizeSafeMediaUrl(input.thumbnail_url);
  }
  if (input.product_id !== void 0) {
    if (input.product_id === null || Number(input.product_id) <= 0) {
      reel.product_id = null;
    } else {
      const prod = await getProductById3(Number(input.product_id));
      if (!prod) throw new Error("Linked product does not exist in your store.");
      reel.product_id = prod.id;
    }
  }
  if (input.sort_order !== void 0 && Number.isFinite(Number(input.sort_order))) {
    reel.sort_order = Math.round(Number(input.sort_order));
  }
  if (input.is_published !== void 0) {
    reel.is_published = Boolean(input.is_published);
  }
  reel.updated_at = (/* @__PURE__ */ new Date()).toISOString();
  await writeStoreJson(STORE_KEYS.reels, blob);
  return reel;
}
async function deleteShoppingReel(id) {
  const blob = await readReelsBlob();
  blob.reels = blob.reels.filter((r) => r.id !== id);
  delete blob.likesByReel[String(id)];
  await writeStoreJson(STORE_KEYS.reels, blob);
}
async function toggleReelLike(reelId, viewerKey) {
  const cleanKey = clampText(viewerKey, 80);
  if (!cleanKey) throw new Error("Viewer identifier required.");
  const blob = await readReelsBlob();
  const reel = blob.reels.find((r) => r.id === reelId && r.is_published);
  if (!reel) throw new Error("Reel not found.");
  const key = String(reelId);
  const current = Array.isArray(blob.likesByReel[key]) ? blob.likesByReel[key] : [];
  const idx = current.indexOf(cleanKey);
  let liked = false;
  if (idx >= 0) {
    current.splice(idx, 1);
  } else {
    current.push(cleanKey);
    liked = true;
    void recordGrowthEvent({
      event_type: "reel_like",
      product_id: reel.product_id,
      category_name: "",
      visitor_id: cleanKey,
      session_id: ""
    });
  }
  blob.likesByReel[key] = current;
  reel.likes_count = current.length;
  await writeStoreJson(STORE_KEYS.reels, blob);
  return { liked, likes_count: current.length };
}
async function incrementReelShare(reelId) {
  const blob = await readReelsBlob();
  const reel = blob.reels.find((r) => r.id === reelId && r.is_published);
  if (!reel) return 0;
  reel.shares_count = (reel.shares_count || 0) + 1;
  await writeStoreJson(STORE_KEYS.reels, blob);
  void recordGrowthEvent({
    event_type: "share_click",
    product_id: reel.product_id,
    category_name: "Reels",
    visitor_id: "reel_share",
    session_id: ""
  });
  return reel.shares_count;
}
async function readReviewsBlob() {
  const raw = await readStoreJson(STORE_KEYS.reviews, {});
  return {
    nextId: Number(raw.nextId || 1),
    reviews: Array.isArray(raw.reviews) ? raw.reviews : [],
    reports: Array.isArray(raw.reports) ? raw.reports : []
  };
}
function summarizeReviews(reviews) {
  const breakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let total = 0;
  let sum = 0;
  for (const r of reviews) {
    if (r.status !== "published") continue;
    const star = Math.min(5, Math.max(1, Math.round(r.rating)));
    breakdown[star] += 1;
    total += 1;
    sum += star;
  }
  return {
    average_rating: total > 0 ? Number((sum / total).toFixed(2)) : 0,
    total_reviews: total,
    breakdown
  };
}
async function getProductReviewsPublic(productId) {
  const blob = await readReviewsBlob();
  const productReviews = blob.reviews.filter((r) => r.product_id === productId && r.status === "published").sort((a, b) => b.created_at.localeCompare(a.created_at));
  return {
    summary: summarizeReviews(productReviews),
    reviews: productReviews.map(({ customer_id: _cid, ...pub }) => pub)
  };
}
async function getRatingsMapForProducts() {
  const blob = await readReviewsBlob();
  const map = /* @__PURE__ */ new Map();
  for (const r of blob.reviews) {
    if (r.status !== "published") continue;
    const prev = map.get(r.product_id) || { sum: 0, count: 0 };
    prev.sum += Math.min(5, Math.max(1, Math.round(r.rating)));
    prev.count += 1;
    map.set(r.product_id, prev);
  }
  const out = {};
  for (const [pid, stats] of map.entries()) {
    out[pid] = {
      average_rating: Number((stats.sum / stats.count).toFixed(1)),
      total_reviews: stats.count
    };
  }
  return out;
}
async function getEligibleReviewOrders(customer, productId) {
  const [orders, blob] = await Promise.all([
    listOrdersForCustomer(customer),
    readReviewsBlob()
  ]);
  const reviewedKeys = new Set(
    blob.reviews.filter((r) => r.customer_id === customer.id && r.product_id === productId).map((r) => r.order_id)
  );
  return orders.filter(
    (o) => o.status === "Delivered" && !reviewedKeys.has(o.id) && o.items.some((i) => Number(i.product_id) === productId)
  ).map((o) => ({
    order_id: o.id,
    order_code: o.order_code,
    delivered_at: o.updated_at || o.created_at
  }));
}
async function submitVerifiedReview(customer, input) {
  const rating = Math.round(Number(input.rating));
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    throw new Error("Rating must be between 1 and 5 stars.");
  }
  const comment = clampText(input.comment, 1500);
  if (comment.length < 5) {
    throw new Error("Please write at least 5 characters for your review.");
  }
  const eligible = await getEligibleReviewOrders(customer, input.product_id);
  const match = eligible.find((o) => o.order_id === Number(input.order_id));
  if (!match) {
    throw new Error(
      "Only customers with a delivered purchase of this product (not yet reviewed) can submit a Verified Purchase review."
    );
  }
  const safePhotos = Array.isArray(input.photos) ? input.photos.map((p) => sanitizeSafeMediaUrl(String(p))).filter((u) => u.startsWith("/api/media/")).slice(0, 3) : [];
  const blob = await readReviewsBlob();
  const dup = blob.reviews.find(
    (r) => r.customer_id === customer.id && r.product_id === input.product_id && r.order_id === match.order_id
  );
  if (dup) {
    throw new Error("You have already submitted a review for this delivered purchase.");
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const review = {
    id: blob.nextId++,
    product_id: input.product_id,
    order_id: match.order_id,
    order_code: match.order_code,
    customer_id: customer.id,
    reviewer_name: maskNameForDisplay(customer.full_name),
    rating,
    title: clampText(input.title, 100),
    comment,
    photos: safePhotos,
    verified_purchase: true,
    status: "published",
    reports_count: 0,
    created_at: nowIso,
    updated_at: nowIso
  };
  blob.reviews.unshift(review);
  await writeStoreJson(STORE_KEYS.reviews, blob);
  return review;
}
async function reportProductReview(reviewId, reporterKey, reason) {
  const cleanKey = clampText(reporterKey, 80);
  if (!cleanKey) throw new Error("Reporter identifier required.");
  const blob = await readReviewsBlob();
  const review = blob.reviews.find((r) => r.id === reviewId);
  if (!review) throw new Error("Review not found.");
  const already = blob.reports.some(
    (rep) => rep.review_id === reviewId && rep.reporter_key === cleanKey
  );
  if (!already) {
    blob.reports.push({
      review_id: reviewId,
      reporter_key: cleanKey,
      reason: clampText(reason, 250) || "Suspicious or inappropriate content",
      created_at: (/* @__PURE__ */ new Date()).toISOString()
    });
    review.reports_count = blob.reports.filter((rep) => rep.review_id === reviewId).length;
    await writeStoreJson(STORE_KEYS.reviews, blob);
    return { reported: true, reports_count: review.reports_count };
  }
  return { reported: false, reports_count: review.reports_count };
}
async function listAdminReviews() {
  const [blob, products] = await Promise.all([
    readReviewsBlob(),
    listProducts3(false)
  ]);
  const productMap = new Map(products.map((p) => [p.id, p]));
  return blob.reviews.sort((a, b) => b.reports_count - a.reports_count || b.created_at.localeCompare(a.created_at)).map((r) => ({
    ...r,
    product_name: productMap.get(r.product_id)?.name || `Product #${r.product_id}`
  }));
}
async function moderateReview(reviewId, status) {
  const blob = await readReviewsBlob();
  if (status === "delete") {
    blob.reviews = blob.reviews.filter((r) => r.id !== reviewId);
    blob.reports = blob.reports.filter((rep) => rep.review_id !== reviewId);
  } else {
    const rev = blob.reviews.find((r) => r.id === reviewId);
    if (!rev) throw new Error("Review not found.");
    rev.status = status === "hidden" ? "hidden" : "published";
    rev.updated_at = (/* @__PURE__ */ new Date()).toISOString();
  }
  await writeStoreJson(STORE_KEYS.reviews, blob);
}
async function readReferralBlob() {
  const raw = await readStoreJson(STORE_KEYS.referrals, {});
  return {
    config: {
      ...DEFAULT_REFERRAL_CONFIG,
      ...raw.config || {}
    },
    nextId: Number(raw.nextId || 1),
    codesByCustomer: raw.codesByCustomer && typeof raw.codesByCustomer === "object" ? raw.codesByCustomer : {},
    referrals: Array.isArray(raw.referrals) ? raw.referrals : []
  };
}
function sanitizeReferralConfig(input) {
  const num = (v, fallback, min, max) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };
  return {
    enabled: input.enabled !== void 0 ? Boolean(input.enabled) : DEFAULT_REFERRAL_CONFIG.enabled,
    referrer_reward_points: Math.round(num(input.referrer_reward_points, 50, 0, 5e4)),
    referred_reward_points: Math.round(num(input.referred_reward_points, 25, 0, 5e4)),
    min_order_amount: Math.round(num(input.min_order_amount, 500, 0, 1e5)),
    max_referrals_per_customer: Math.round(num(input.max_referrals_per_customer, 50, 1, 1e4))
  };
}
async function ensureCustomerReferralCode(customerId, blob) {
  const working = blob || await readReferralBlob();
  const key = String(customerId);
  if (working.codesByCustomer[key]) {
    return working.codesByCustomer[key];
  }
  const existingCodes = new Set(Object.values(working.codesByCustomer));
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const bytes = crypto6.randomBytes(6);
    let suffix = "";
    for (let i = 0; i < 6; i += 1) {
      suffix += alphabet[bytes[i] % alphabet.length];
    }
    const candidate = `GB${suffix}`;
    if (!existingCodes.has(candidate)) {
      code = candidate;
      break;
    }
  }
  if (!code) {
    code = `GB${customerId}${crypto6.randomBytes(2).toString("hex").toUpperCase()}`;
  }
  working.codesByCustomer[key] = code;
  if (!blob) {
    await writeStoreJson(STORE_KEYS.referrals, working);
  }
  return code;
}
async function getCustomerReferralSummary(customerId) {
  const blob = await readReferralBlob();
  const existed = Boolean(blob.codesByCustomer[String(customerId)]);
  const code = await ensureCustomerReferralCode(customerId, blob);
  if (!existed) {
    await writeStoreJson(STORE_KEYS.referrals, blob);
  }
  const mine = blob.referrals.filter((r) => r.referrer_customer_id === customerId).sort((a, b) => b.created_at.localeCompare(a.created_at));
  return {
    config: blob.config,
    referral_code: code,
    total_referrals: mine.length,
    rewarded_count: mine.filter((r) => r.status === "rewarded").length,
    pending_count: mine.filter((r) => r.status === "pending").length,
    total_points_earned: mine.filter((r) => r.status === "rewarded").reduce((sum, r) => sum + r.referrer_reward_points, 0),
    history: mine.slice(0, 50).map((r) => ({
      id: r.id,
      referred_display_name: r.referred_display_name,
      order_code: r.qualifying_order_code,
      status: r.status,
      reward_points: r.referrer_reward_points,
      created_at: r.created_at,
      rewarded_at: r.rewarded_at
    }))
  };
}
async function attachReferralToOrder(order, buyerCustomer, rawCode) {
  const code = String(rawCode || "").trim().toUpperCase();
  if (!code || !/^GB[A-Z0-9]{4,12}$/.test(code)) {
    return { attached: false };
  }
  const blob = await readReferralBlob();
  if (!blob.config.enabled) {
    return { attached: false, reason: "Referral program is currently disabled." };
  }
  const entry = Object.entries(blob.codesByCustomer).find(([, c]) => c === code);
  if (!entry) {
    return { attached: false, reason: "Invalid referral code." };
  }
  const referrerId = Number(entry[0]);
  if (buyerCustomer && buyerCustomer.id === referrerId) {
    return { attached: false, reason: "You cannot use your own referral code." };
  }
  const { registeredCustomers } = await getAdminRegisteredCustomersAndSubscribers();
  const referrer = registeredCustomers.find((rc) => rc.id === referrerId);
  if (!referrer) {
    return { attached: false, reason: "Referrer account not found." };
  }
  const orderPhoneNorm = normalizePhone(order.customer_phone || "");
  const referrerPhoneNorm = normalizePhone(referrer.phone || "");
  if (referrerPhoneNorm.length >= 6 && orderPhoneNorm === referrerPhoneNorm) {
    return { attached: false, reason: "Self-referrals are not permitted." };
  }
  if (buyerCustomer && buyerCustomer.email.toLowerCase() === referrer.email.toLowerCase()) {
    return { attached: false, reason: "Self-referrals are not permitted." };
  }
  const existingForReferrer = blob.referrals.filter(
    (r) => r.referrer_customer_id === referrerId && r.status !== "voided"
  ).length;
  if (existingForReferrer >= blob.config.max_referrals_per_customer) {
    return { attached: false, reason: "Referral reward limit reached for this code." };
  }
  const dupOrder = blob.referrals.some((r) => r.qualifying_order_id === order.id);
  if (dupOrder) return { attached: false };
  const referredEmailNorm = buyerCustomer ? buyerCustomer.email.toLowerCase() : "";
  const dupPerson = blob.referrals.some(
    (r) => r.status !== "voided" && (buyerCustomer && r.referred_customer_id === buyerCustomer.id || referredEmailNorm && r.referred_email_norm === referredEmailNorm)
  );
  if (dupPerson) {
    return { attached: false, reason: "Referral already applied for this account." };
  }
  const rec = {
    id: blob.nextId++,
    referrer_customer_id: referrerId,
    referred_customer_id: buyerCustomer ? buyerCustomer.id : null,
    referred_display_name: maskNameForDisplay(order.customer_name),
    referred_email_norm: referredEmailNorm,
    referral_code: code,
    qualifying_order_id: order.id,
    qualifying_order_code: order.order_code,
    qualifying_order_amount: Number(order.subtotal || 0),
    status: "pending",
    referrer_reward_points: blob.config.referrer_reward_points,
    referred_reward_points: blob.config.referred_reward_points,
    created_at: (/* @__PURE__ */ new Date()).toISOString(),
    rewarded_at: null
  };
  blob.referrals.unshift(rec);
  await writeStoreJson(STORE_KEYS.referrals, blob);
  return { attached: true };
}
async function processReferralRewardOnOrderDelivered(order) {
  const refBlob = await readReferralBlob();
  const pendingRef = refBlob.referrals.find(
    (r) => r.qualifying_order_id === order.id && r.status === "pending"
  );
  if (!pendingRef) return;
  if (Number(order.subtotal || 0) < refBlob.config.min_order_amount) {
    pendingRef.status = "voided";
    await writeStoreJson(STORE_KEYS.referrals, refBlob);
    return;
  }
  const loyaltyBlob = await readLoyaltyBlob();
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const expiresAt = loyaltyBlob.config.expiry_days > 0 ? new Date(Date.now() + loyaltyBlob.config.expiry_days * DAY_MS2).toISOString() : null;
  let changedLoyalty = false;
  if (pendingRef.referrer_reward_points > 0) {
    const res1 = applyLoyaltyLedgerEntry(loyaltyBlob, {
      customer_id: pendingRef.referrer_customer_id,
      tx_type: "referral",
      points: pendingRef.referrer_reward_points,
      order_id: order.id,
      order_code: order.order_code,
      note: `Referral reward for order ${order.order_code}`,
      idempotency_key: `referral:referrer:${pendingRef.id}`,
      expires_at: expiresAt
    });
    changedLoyalty = changedLoyalty || res1.applied;
  }
  if (pendingRef.referred_customer_id && pendingRef.referred_reward_points > 0) {
    const res2 = applyLoyaltyLedgerEntry(loyaltyBlob, {
      customer_id: pendingRef.referred_customer_id,
      tx_type: "referral",
      points: pendingRef.referred_reward_points,
      order_id: order.id,
      order_code: order.order_code,
      note: `Welcome referral bonus for order ${order.order_code}`,
      idempotency_key: `referral:referred:${pendingRef.id}`,
      expires_at: expiresAt
    });
    changedLoyalty = changedLoyalty || res2.applied;
  }
  pendingRef.status = "rewarded";
  pendingRef.rewarded_at = nowIso;
  if (changedLoyalty) {
    await writeStoreJson(STORE_KEYS.loyalty, loyaltyBlob);
  }
  await writeStoreJson(STORE_KEYS.referrals, refBlob);
}
async function updateReferralConfig(input) {
  const blob = await readReferralBlob();
  blob.config = sanitizeReferralConfig({ ...blob.config, ...input });
  await writeStoreJson(STORE_KEYS.referrals, blob);
  return blob.config;
}
async function getAdminLoyaltyOverview() {
  const [loyaltyBlob, refBlob, wishlistData] = await Promise.all([
    readLoyaltyBlob(),
    readReferralBlob(),
    getAdminWishlistAnalytics()
  ]);
  const accounts = Object.values(loyaltyBlob.accounts);
  return {
    config: loyaltyBlob.config,
    referral_config: refBlob.config,
    totals: {
      total_accounts: accounts.length,
      outstanding_points: accounts.reduce((s, a) => s + Math.max(0, a.balance_points), 0),
      lifetime_earned: accounts.reduce((s, a) => s + a.lifetime_earned, 0),
      lifetime_redeemed: accounts.reduce((s, a) => s + a.lifetime_redeemed, 0),
      total_referrals: refBlob.referrals.length,
      rewarded_referrals: refBlob.referrals.filter((r) => r.status === "rewarded").length,
      pending_referrals: refBlob.referrals.filter((r) => r.status === "pending").length
    },
    recent_transactions: loyaltyBlob.transactions.slice(0, 80).map((t) => ({
      ...t,
      customer_label: loyaltyBlob.accounts[String(t.customer_id)]?.customer_label || `Customer #${t.customer_id}`
    })),
    referrals: refBlob.referrals.slice(0, 100),
    wishlist_analytics: wishlistData.items
  };
}
var ALLOWED_GROWTH_EVENTS = /* @__PURE__ */ new Set([
  "product_view",
  "cart_add",
  "wishlist_add",
  "reel_view",
  "reel_like",
  "share_click"
]);
async function recordGrowthEvent(input) {
  if (!ALLOWED_GROWTH_EVENTS.has(input.event_type)) {
    return;
  }
  const eventType = input.event_type;
  const pid = input.product_id !== null && input.product_id !== void 0 && Number.isInteger(Number(input.product_id)) && Number(input.product_id) > 0 ? Number(input.product_id) : null;
  const blob = await readStoreJson(STORE_KEYS.growth, { events: [] });
  if (!Array.isArray(blob.events)) blob.events = [];
  blob.events.unshift({
    event_type: eventType,
    product_id: pid,
    category_name: clampText(input.category_name, 80),
    visitor_id: clampText(input.visitor_id, 64) || "anon",
    session_id: clampText(input.session_id, 64),
    created_at: (/* @__PURE__ */ new Date()).toISOString()
  });
  if (blob.events.length > MAX_GROWTH_EVENTS) {
    blob.events = blob.events.slice(0, MAX_GROWTH_EVENTS);
  }
  await writeStoreJson(STORE_KEYS.growth, blob);
}
async function getAdminGrowthCenter() {
  const [
    analyticsPayload,
    searchPayload,
    products,
    orders,
    wishlistData,
    reelsBlob,
    reviewsBlob,
    loyaltyBlob,
    refBlob,
    growthBlob
  ] = await Promise.all([
    getAdminAnalytics3(),
    getAdminSearchAnalytics(),
    listProducts3(false),
    listAllOrders3("", ""),
    getAdminWishlistAnalytics(),
    readReelsBlob(),
    readReviewsBlob(),
    readLoyaltyBlob(),
    readReferralBlob(),
    readStoreJson(STORE_KEYS.growth, { events: [] })
  ]);
  const productMap = new Map(products.map((p) => [p.id, p]));
  const events = Array.isArray(growthBlob.events) ? growthBlob.events : [];
  const visitorFirstSeen = /* @__PURE__ */ new Map();
  const visitorSessionCount = /* @__PURE__ */ new Map();
  const sevenDaysAgo = Date.now() - 7 * DAY_MS2;
  for (const s of analyticsPayload.active_sessions) {
    const code = s.visitor_code;
    const seen = new Date(s.first_seen_at).getTime();
    visitorSessionCount.set(code, (visitorSessionCount.get(code) || 0) + 1);
    const prev = visitorFirstSeen.get(code);
    if (!prev || seen < prev) visitorFirstSeen.set(code, seen);
  }
  const returningFromSessions = Array.from(visitorSessionCount.values()).filter((c) => c > 1).length;
  const newFromSessions = Array.from(visitorFirstSeen.values()).filter((ts) => ts >= sevenDaysAgo).length;
  const totalUnique = analyticsPayload.summary.total_unique_visitors;
  const weeklyUnique = analyticsPayload.summary.weekly_visitors;
  const newVisitors7d = Math.max(newFromSessions, Math.min(weeklyUnique, Math.max(0, weeklyUnique - returningFromSessions)));
  const returningVisitors7d = Math.max(returningFromSessions, Math.max(0, totalUnique - weeklyUnique));
  const viewCounts = /* @__PURE__ */ new Map();
  const cartCounts = /* @__PURE__ */ new Map();
  let totalViews = 0;
  let totalCartAdds = 0;
  for (const ev of events) {
    if (ev.event_type === "product_view") {
      totalViews += 1;
      if (ev.product_id) viewCounts.set(ev.product_id, (viewCounts.get(ev.product_id) || 0) + 1);
    } else if (ev.event_type === "cart_add") {
      totalCartAdds += 1;
      if (ev.product_id) cartCounts.set(ev.product_id, (cartCounts.get(ev.product_id) || 0) + 1);
    }
  }
  const salesMap = /* @__PURE__ */ new Map();
  for (const order of orders) {
    if (order.status === "Cancelled") continue;
    for (const item of order.items) {
      const pid = Number(item.product_id || 0);
      if (pid <= 0) continue;
      const prev = salesMap.get(pid) || {
        qty: 0,
        revenue: 0,
        fallbackName: item.product_name,
        fallbackImg: item.product_image
      };
      prev.qty += Number(item.quantity || 0);
      prev.revenue += Number(item.line_total || 0);
      salesMap.set(pid, prev);
    }
  }
  const mapTopCount = (counts) => Array.from(counts.entries()).map(([pid, count]) => {
    const p = productMap.get(pid);
    return {
      product_id: pid,
      product_name: p?.name || `Product #${pid}`,
      category_name: p?.category_name || "General",
      image_url: p?.images?.[0] || "",
      price: Number(p?.price || 0),
      stock: Number(p?.stock || 0),
      count
    };
  }).sort((a, b) => b.count - a.count).slice(0, 10);
  const bestSelling = Array.from(salesMap.entries()).map(([pid, info]) => {
    const p = productMap.get(pid);
    return {
      product_id: pid,
      product_name: p?.name || info.fallbackName || `Product #${pid}`,
      category_name: p?.category_name || "General",
      image_url: p?.images?.[0] || info.fallbackImg || "",
      price: Number(p?.price || 0),
      stock: Number(p?.stock || 0),
      count: info.qty,
      revenue: Number(info.revenue.toFixed(2))
    };
  }).sort((a, b) => b.count - a.count || (b.revenue || 0) - (a.revenue || 0)).slice(0, 10);
  const publishedReviews = reviewsBlob.reviews.filter((r) => r.status === "published");
  const avgStoreRating = publishedReviews.length > 0 ? Number(
    (publishedReviews.reduce((s, r) => s + r.rating, 0) / publishedReviews.length).toFixed(2)
  ) : 0;
  return {
    visitors: {
      online_visitors: analyticsPayload.summary.online_visitors,
      total_unique_visitors: totalUnique,
      new_visitors_7d: newVisitors7d,
      returning_visitors_7d: returningVisitors7d,
      today_visitors: analyticsPayload.summary.today_visitors,
      weekly_visitors: weeklyUnique,
      monthly_visitors: analyticsPayload.summary.monthly_visitors,
      total_page_views: analyticsPayload.summary.total_page_views
    },
    products: {
      total_product_views: totalViews,
      total_cart_additions: totalCartAdds,
      total_wishlist_saves: wishlistData.total_saves,
      most_viewed_products: mapTopCount(viewCounts),
      best_selling_products: bestSelling,
      most_wishlisted_products: wishlistData.items.slice(0, 10),
      top_cart_added_products: mapTopCount(cartCounts)
    },
    search: searchPayload,
    engagement: {
      total_reels: reelsBlob.reels.length,
      published_reels: reelsBlob.reels.filter((r) => r.is_published).length,
      total_reel_likes: Object.values(reelsBlob.likesByReel).reduce(
        (s, list) => s + (Array.isArray(list) ? list.length : 0),
        0
      ),
      total_reel_shares: reelsBlob.reels.reduce((s, r) => s + (r.shares_count || 0), 0),
      total_published_reviews: publishedReviews.length,
      reported_reviews_count: reviewsBlob.reviews.filter((r) => r.reports_count > 0).length,
      avg_store_rating: avgStoreRating,
      total_loyalty_points_outstanding: Object.values(loyaltyBlob.accounts).reduce(
        (s, a) => s + Math.max(0, a.balance_points),
        0
      ),
      total_referrals: refBlob.referrals.length,
      rewarded_referrals: refBlob.referrals.filter((r) => r.status === "rewarded").length
    }
  };
}

// server/platformUpgradeRoutes.ts
function asyncHandler(fn) {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
}
var IMAGE_MIME_TO_EXT = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif"
};
var VIDEO_MIME_TO_EXT = {
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/ogg": ".ogg",
  "video/quicktime": ".mov"
};
function isValidImageBufferLocal(buf) {
  if (!buf || buf.length < 12) return false;
  if (buf[0] === 255 && buf[1] === 216 && buf[2] === 255) return true;
  if (buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71) return true;
  if (buf.subarray(0, 6).toString("ascii") === "GIF87a" || buf.subarray(0, 6).toString("ascii") === "GIF89a") return true;
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") return true;
  return false;
}
var reviewPhotoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = Object.keys(IMAGE_MIME_TO_EXT);
    if (!allowed.includes(file.mimetype.toLowerCase())) {
      cb(new Error("Only PNG, JPG, GIF, or WebP images are allowed."));
      return;
    }
    cb(null, true);
  }
});
var reelVideoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = Object.keys(VIDEO_MIME_TO_EXT);
    if (!allowed.includes(file.mimetype.toLowerCase())) {
      cb(new Error("Only MP4, WebM, MOV, or OGG video files are allowed (max 25 MB)."));
      return;
    }
    cb(null, true);
  }
});
var growthRateMap = /* @__PURE__ */ new Map();
function checkGrowthRateLimit(key) {
  const now = Date.now();
  const entry = growthRateMap.get(key);
  if (!entry || entry.resetAt < now) {
    growthRateMap.set(key, { count: 1, resetAt: now + 6e4 });
    return true;
  }
  if (entry.count >= 60) return false;
  entry.count += 1;
  return true;
}
function registerPlatformUpgradeRoutes(app2) {
  app2.get(
    "/api/customer/wishlist",
    requireCustomer,
    asyncHandler(async (req, res) => {
      const items = await getCustomerWishlist(req.customer.id);
      res.json({ items });
    })
  );
  app2.post(
    "/api/customer/wishlist/toggle",
    requireCustomer,
    asyncHandler(async (req, res) => {
      const productId = Number(req.body?.product_id);
      if (!Number.isInteger(productId) || productId <= 0) {
        res.status(400).json({ error: "Invalid product ID." });
        return;
      }
      try {
        const result = await toggleCustomerWishlist(req.customer.id, productId);
        res.json(result);
      } catch (err) {
        res.status(404).json({ error: err instanceof Error ? err.message : "Unable to update wishlist." });
      }
    })
  );
  app2.delete(
    "/api/customer/wishlist/:productId",
    requireCustomer,
    asyncHandler(async (req, res) => {
      const productId = Number(req.params.productId);
      if (!Number.isInteger(productId) || productId <= 0) {
        res.status(400).json({ error: "Invalid product ID." });
        return;
      }
      const items = await removeCustomerWishlistItem(req.customer.id, productId);
      res.json({ items });
    })
  );
  app2.post(
    "/api/customer/wishlist/sync",
    requireCustomer,
    asyncHandler(async (req, res) => {
      const productIds = Array.isArray(req.body?.product_ids) ? req.body.product_ids : [];
      const items = await syncGuestWishlistToCustomer(req.customer.id, productIds);
      res.json({ items });
    })
  );
  app2.get(
    "/api/customer/rewards",
    requireCustomer,
    asyncHandler(async (req, res) => {
      const summary = await getCustomerLoyaltySummary(req.customer.id);
      res.json(summary);
    })
  );
  app2.post(
    "/api/customer/rewards/preview",
    requireCustomer,
    asyncHandler(async (req, res) => {
      const pointsRequested = Number(req.body?.points || 0);
      const subtotal = Number(req.body?.subtotal || 0);
      const preview = await previewPointsRedemption(
        req.customer.id,
        pointsRequested,
        subtotal
      );
      res.json(preview);
    })
  );
  app2.get(
    "/api/reels",
    asyncHandler(async (req, res) => {
      const signedIn = await getAuthenticatedCustomerState(req);
      const visitorHeader = String(req.headers["x-visitor-id"] || req.query.visitor_id || "").trim();
      const viewerKey = signedIn?.customer ? `cust_${signedIn.customer.id}` : /^[a-zA-Z0-9_-]{8,64}$/.test(visitorHeader) ? `vis_${visitorHeader}` : "";
      const reels = await listShoppingReels(true, viewerKey);
      res.json({ reels });
    })
  );
  app2.post(
    "/api/reels/:id/like",
    asyncHandler(async (req, res) => {
      const reelId = Number(req.params.id);
      if (!Number.isInteger(reelId) || reelId <= 0) {
        res.status(400).json({ error: "Invalid reel ID." });
        return;
      }
      const signedIn = await getAuthenticatedCustomerState(req);
      const rawVisitor = typeof req.body?.visitor_id === "string" ? req.body.visitor_id.trim() : "";
      const viewerKey = signedIn?.customer ? `cust_${signedIn.customer.id}` : /^[a-zA-Z0-9_-]{8,64}$/.test(rawVisitor) ? `vis_${rawVisitor}` : "";
      if (!viewerKey) {
        res.status(400).json({ error: "Visitor ID required to like a reel." });
        return;
      }
      try {
        const result = await toggleReelLike(reelId, viewerKey);
        res.json(result);
      } catch (err) {
        res.status(404).json({ error: err instanceof Error ? err.message : "Unable to like reel." });
      }
    })
  );
  app2.post(
    "/api/reels/:id/share",
    asyncHandler(async (req, res) => {
      const reelId = Number(req.params.id);
      if (!Number.isInteger(reelId) || reelId <= 0) {
        res.status(400).json({ error: "Invalid reel ID." });
        return;
      }
      const shares = await incrementReelShare(reelId);
      res.json({ shares_count: shares });
    })
  );
  app2.get(
    "/api/admin/reels",
    requireAdmin2,
    asyncHandler(async (_req, res) => {
      const reels = await listShoppingReels(false);
      res.json({ reels });
    })
  );
  app2.post("/api/admin/reels/upload-video", requireAdmin2, (req, res) => {
    reelVideoUpload.single("video")(req, res, async (err) => {
      if (err) {
        res.status(400).json({ error: err.message || "Video upload failed." });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: "No video file provided." });
        return;
      }
      if (!isValidVideoBuffer(req.file.buffer)) {
        res.status(400).json({
          error: "The selected file is not a valid MP4, WebM, MOV, or OGG video."
        });
        return;
      }
      try {
        const ext = VIDEO_MIME_TO_EXT[req.file.mimetype.toLowerCase()] || ".mp4";
        const mediaId = `${crypto7.randomUUID()}${ext}`;
        await saveMediaAsset3(mediaId, req.file.mimetype, req.file.buffer);
        const usingSupabase = await canUseSupabase();
        if (!process.env.VERCEL && !usingSupabase) {
          fs2.writeFileSync(path2.resolve(UPLOADS_DIR, mediaId), req.file.buffer);
        }
        res.json({ url: `/api/media/${mediaId}` });
      } catch (saveErr) {
        res.status(500).json({
          error: saveErr instanceof Error ? saveErr.message : "Unable to save video."
        });
      }
    });
  });
  app2.post(
    "/api/admin/reels",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      try {
        const reel = await createShoppingReel({
          title: String(b.title || ""),
          description: typeof b.description === "string" ? b.description : "",
          source_type: b.source_type === "youtube" ? "youtube" : "upload",
          video_url: String(b.video_url || ""),
          thumbnail_url: typeof b.thumbnail_url === "string" ? b.thumbnail_url : "",
          product_id: b.product_id ? Number(b.product_id) : null,
          sort_order: b.sort_order !== void 0 ? Number(b.sort_order) : void 0,
          is_published: b.is_published !== false
        });
        res.status(201).json({ reel });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : "Unable to create reel." });
      }
    })
  );
  app2.put(
    "/api/admin/reels/:id",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Invalid reel ID." });
        return;
      }
      const b = req.body || {};
      try {
        const reel = await updateShoppingReel(id, {
          title: typeof b.title === "string" ? b.title : void 0,
          description: typeof b.description === "string" ? b.description : void 0,
          source_type: b.source_type === "youtube" || b.source_type === "upload" ? b.source_type : void 0,
          video_url: typeof b.video_url === "string" ? b.video_url : void 0,
          thumbnail_url: typeof b.thumbnail_url === "string" ? b.thumbnail_url : void 0,
          product_id: b.product_id === null ? null : b.product_id !== void 0 ? Number(b.product_id) : void 0,
          sort_order: b.sort_order !== void 0 ? Number(b.sort_order) : void 0,
          is_published: b.is_published !== void 0 ? Boolean(b.is_published) : void 0
        });
        res.json({ reel });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : "Unable to update reel." });
      }
    })
  );
  app2.delete(
    "/api/admin/reels/:id",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Invalid reel ID." });
        return;
      }
      await deleteShoppingReel(id);
      res.json({ ok: true });
    })
  );
  app2.get(
    "/api/reviews/ratings-map",
    asyncHandler(async (_req, res) => {
      const ratings = await getRatingsMapForProducts();
      res.json({ ratings });
    })
  );
  app2.get(
    "/api/products/:id/reviews",
    asyncHandler(async (req, res) => {
      const productId = Number(req.params.id);
      if (!Number.isInteger(productId) || productId <= 0) {
        res.status(400).json({ error: "Invalid product ID." });
        return;
      }
      const [publicData, signedIn] = await Promise.all([
        getProductReviewsPublic(productId),
        getAuthenticatedCustomerState(req)
      ]);
      const eligibleOrders = signedIn?.customer ? await getEligibleReviewOrders(signedIn.customer, productId) : [];
      res.json({
        ...publicData,
        eligible_orders: eligibleOrders
      });
    })
  );
  app2.post("/api/customer/reviews/upload-photo", requireCustomer, (req, res) => {
    reviewPhotoUpload.single("image")(req, res, async (err) => {
      if (err) {
        res.status(400).json({ error: err.message || "Image upload failed." });
        return;
      }
      if (!req.file || !isValidImageBufferLocal(req.file.buffer)) {
        res.status(400).json({ error: "Please select a valid PNG, JPG, GIF, or WebP image." });
        return;
      }
      try {
        const ext = IMAGE_MIME_TO_EXT[req.file.mimetype.toLowerCase()] || ".jpg";
        const mediaId = `${crypto7.randomUUID()}${ext}`;
        await saveMediaAsset3(mediaId, req.file.mimetype, req.file.buffer);
        const usingSupabase = await canUseSupabase();
        if (!process.env.VERCEL && !usingSupabase) {
          fs2.writeFileSync(path2.resolve(UPLOADS_DIR, mediaId), req.file.buffer);
        }
        res.json({ url: `/api/media/${mediaId}` });
      } catch (saveErr) {
        res.status(500).json({
          error: saveErr instanceof Error ? saveErr.message : "Unable to save review photo."
        });
      }
    });
  });
  app2.post(
    "/api/products/:id/reviews",
    requireCustomer,
    asyncHandler(async (req, res) => {
      const productId = Number(req.params.id);
      if (!Number.isInteger(productId) || productId <= 0) {
        res.status(400).json({ error: "Invalid product ID." });
        return;
      }
      const b = req.body || {};
      try {
        const review = await submitVerifiedReview(req.customer, {
          product_id: productId,
          order_id: Number(b.order_id),
          rating: Number(b.rating),
          title: typeof b.title === "string" ? b.title : "",
          comment: String(b.comment || ""),
          photos: Array.isArray(b.photos) ? b.photos : []
        });
        res.status(201).json({ review });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Unable to submit review.";
        const status = msg.toLowerCase().includes("only customers") ? 403 : 400;
        res.status(status).json({ error: msg });
      }
    })
  );
  app2.post(
    "/api/reviews/:id/report",
    asyncHandler(async (req, res) => {
      const reviewId = Number(req.params.id);
      if (!Number.isInteger(reviewId) || reviewId <= 0) {
        res.status(400).json({ error: "Invalid review ID." });
        return;
      }
      const signedIn = await getAuthenticatedCustomerState(req);
      const rawVisitor = typeof req.body?.visitor_id === "string" ? req.body.visitor_id.trim() : "";
      const reporterKey = signedIn?.customer ? `cust_${signedIn.customer.id}` : /^[a-zA-Z0-9_-]{8,64}$/.test(rawVisitor) ? `vis_${rawVisitor}` : `ip_${String(req.ip || "anon").slice(0, 40)}`;
      const reason = typeof req.body?.reason === "string" ? req.body.reason : "";
      try {
        const result = await reportProductReview(reviewId, reporterKey, reason);
        res.json(result);
      } catch (err) {
        res.status(404).json({ error: err instanceof Error ? err.message : "Review not found." });
      }
    })
  );
  app2.get(
    "/api/admin/reviews",
    requireAdmin2,
    asyncHandler(async (_req, res) => {
      const reviews = await listAdminReviews();
      res.json({ reviews });
    })
  );
  app2.patch(
    "/api/admin/reviews/:id",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const action = req.body?.status;
      if (!Number.isInteger(id) || id <= 0 || !["published", "hidden", "delete"].includes(action)) {
        res.status(400).json({ error: "Invalid moderation request." });
        return;
      }
      try {
        await moderateReview(id, action);
        res.json({ ok: true });
      } catch (err) {
        res.status(404).json({ error: err instanceof Error ? err.message : "Review not found." });
      }
    })
  );
  app2.get(
    "/api/customer/referrals",
    requireCustomer,
    asyncHandler(async (req, res) => {
      const summary = await getCustomerReferralSummary(req.customer.id);
      res.json(summary);
    })
  );
  app2.get(
    "/api/admin/loyalty",
    requireAdmin2,
    asyncHandler(async (_req, res) => {
      const payload = await getAdminLoyaltyOverview();
      res.json(payload);
    })
  );
  app2.put(
    "/api/admin/loyalty/config",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const config = await updateLoyaltyConfig(req.body || {});
      res.json({ config });
    })
  );
  app2.put(
    "/api/admin/referrals/config",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const config = await updateReferralConfig(req.body || {});
      res.json({ config });
    })
  );
  app2.post(
    "/api/admin/loyalty/adjust",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const customerId = Number(req.body?.customer_id);
      const points = Number(req.body?.points);
      const note = typeof req.body?.note === "string" ? req.body.note : "";
      if (!Number.isInteger(customerId) || customerId <= 0) {
        res.status(400).json({ error: "Valid customer ID required." });
        return;
      }
      try {
        const summary = await adminAdjustCustomerPoints({
          customer_id: customerId,
          points,
          note
        });
        res.json({ summary });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : "Unable to adjust points." });
      }
    })
  );
  app2.post(
    "/api/growth/event",
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      const visitorId = typeof b.visitor_id === "string" ? b.visitor_id.trim() : "";
      const rateKey = `${visitorId || req.ip || "anon"}`;
      if (!checkGrowthRateLimit(rateKey)) {
        res.status(429).json({ ok: false });
        return;
      }
      await recordGrowthEvent({
        event_type: String(b.event_type || ""),
        product_id: b.product_id ? Number(b.product_id) : null,
        category_name: typeof b.category_name === "string" ? b.category_name : "",
        visitor_id: visitorId || "anon",
        session_id: typeof b.session_id === "string" ? b.session_id : ""
      });
      res.json({ ok: true });
    })
  );
  app2.get(
    "/api/admin/growth-center",
    requireAdmin2,
    asyncHandler(async (_req, res) => {
      const payload = await getAdminGrowthCenter();
      res.json(payload);
    })
  );
  app2.get(
    "/api/admin/supabase-schema-v2",
    requireAdmin2,
    asyncHandler(async (_req, res) => {
      const schemaPath = path2.resolve(process.cwd(), "supabase", "schema_upgrade_v2.sql");
      if (!fs2.existsSync(schemaPath)) {
        res.status(404).json({ error: "Upgrade schema file not found." });
        return;
      }
      res.json({ sql: fs2.readFileSync(schemaPath, "utf8") });
    })
  );
}

// server/ogMeta.ts
import fs3 from "fs";
import path3 from "path";
var DEFAULT_PUBLIC_ORIGIN = "https://genie-bazar-bd.vercel.app";
function escapeHtmlAttr(raw) {
  return raw.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function collapseText(raw, maxLen) {
  const cleaned = String(raw || "").replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, Math.max(0, maxLen - 1)).trimEnd()}\u2026`;
}
function resolvePublicOrigin(protocol, hostHeader) {
  const rawHost = String(hostHeader || "").split(",")[0].trim();
  if (!rawHost || rawHost.includes("localhost") || rawHost.includes("127.0.0.1") || !/^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(rawHost)) {
    return DEFAULT_PUBLIC_ORIGIN;
  }
  const safeProto = protocol === "http" ? "http" : "https";
  return `${safeProto}://${rawHost}`;
}
function resolveSafeImageUrl(rawUrl, origin) {
  const fallback = `${origin}/brand/genie-bazar-logo.png`;
  if (!rawUrl || typeof rawUrl !== "string") return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return `${origin}${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
}
function detectImageMimeType(url) {
  const lower = url.split("?")[0].split("#")[0].toLowerCase();
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  return "image/jpeg";
}
function currencyCodeFromSymbol(symbol) {
  const s = (symbol || "").trim().toUpperCase();
  if (s === "\u09F3" || s === "BDT" || s === "TK") return "BDT";
  if (s === "$" || s === "USD") return "USD";
  if (s === "\xA3" || s === "GBP") return "GBP";
  if (s === "\u20AC" || s === "EUR") return "EUR";
  if (s === "\u20B9" || s === "INR") return "INR";
  return "BDT";
}
function buildProductOgMeta(product, settings, origin) {
  const siteName = settings.site_name || "GENIE BAZAR";
  const symbol = settings.currency_symbol || "\u09F3";
  const shortName = collapseText(product.name, 90);
  const formattedPrice = `${symbol}${Number(product.price || 0).toLocaleString("en-US", {
    maximumFractionDigits: 2
  })}`;
  const title = `${shortName} \u2014 ${formattedPrice} | ${siteName}`;
  const descSource = product.description?.trim() ? product.description : `${shortName} (${formattedPrice}) \u2014 Order now or shop online at ${siteName}. Nationwide delivery across Bangladesh.`;
  const description = collapseText(descSource, 160);
  const primaryImage = Array.isArray(product.images) ? product.images.find((u) => typeof u === "string" && u.trim().length > 0) || "" : "";
  const imageUrl = resolveSafeImageUrl(primaryImage, origin);
  const imageType = detectImageMimeType(imageUrl);
  const canonicalUrl = `${origin}/p/${product.id}`;
  return {
    title,
    description,
    imageUrl,
    imageType,
    imageAlt: shortName,
    canonicalUrl,
    siteName,
    type: "product",
    priceAmount: Number(product.price || 0),
    priceCurrency: currencyCodeFromSymbol(symbol),
    availability: product.stock > 0 || product.product_type === "external" && Boolean(product.external_url) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock"
  };
}
function buildNewsOgMeta(article, siteName, origin) {
  const brand = siteName || "GENIE BAZAR";
  const headline = collapseText(article.title, 110);
  const title = `${headline} | ${brand} News`;
  const summarySource = (article.summary || article.body || headline).trim();
  const description = collapseText(summarySource, 160);
  let safeImageUrl = "";
  if (article.image_url && typeof article.image_url === "string") {
    const trimmed = article.image_url.trim();
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "https:") {
        safeImageUrl = parsed.toString();
      }
    } catch {
      safeImageUrl = "";
    }
  }
  const imageType = safeImageUrl ? detectImageMimeType(safeImageUrl) : "";
  const canonicalUrl = `${origin}/news/${encodeURIComponent(article.id)}`;
  return {
    title,
    description,
    imageUrl: safeImageUrl,
    imageType,
    imageAlt: collapseText(article.image_alt || headline, 120),
    canonicalUrl,
    siteName: `${brand} News`,
    type: "article",
    publishedTime: article.published_at
  };
}
function buildMetaBlock(og) {
  const t = escapeHtmlAttr(og.title);
  const d = escapeHtmlAttr(og.description);
  const img = escapeHtmlAttr(og.imageUrl);
  const imgType = escapeHtmlAttr(og.imageType);
  const imgAlt = escapeHtmlAttr(og.imageAlt);
  const url = escapeHtmlAttr(og.canonicalUrl);
  const site = escapeHtmlAttr(og.siteName);
  const hasImage = Boolean(og.imageUrl);
  const lines = [
    `<title>${t}</title>`,
    `<meta name="description" content="${d}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="${og.type}" />`,
    `<meta property="og:site_name" content="${site}" />`,
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${d}" />`,
    `<meta property="og:url" content="${url}" />`
  ];
  if (hasImage) {
    lines.push(
      `<meta property="og:image" content="${img}" />`,
      `<meta property="og:image:secure_url" content="${img}" />`,
      `<meta property="og:image:type" content="${imgType}" />`,
      `<meta property="og:image:alt" content="${imgAlt}" />`
    );
  }
  lines.push(
    `<meta name="twitter:card" content="${hasImage ? "summary_large_image" : "summary"}" />`,
    `<meta name="twitter:title" content="${t}" />`,
    `<meta name="twitter:description" content="${d}" />`
  );
  if (hasImage) {
    lines.push(
      `<meta name="twitter:image" content="${img}" />`,
      `<meta name="twitter:image:alt" content="${imgAlt}" />`
    );
  }
  if (og.type === "article") {
    if (og.publishedTime) {
      lines.push(
        `<meta property="article:published_time" content="${escapeHtmlAttr(og.publishedTime)}" />`
      );
    }
    const articleSchema = {
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      headline: og.imageAlt,
      description: og.description,
      datePublished: og.publishedTime || void 0,
      mainEntityOfPage: og.canonicalUrl,
      publisher: {
        "@type": "Organization",
        name: og.siteName
      }
    };
    if (hasImage) {
      articleSchema.image = [og.imageUrl];
    }
    lines.push(
      `<script type="application/ld+json">${JSON.stringify(articleSchema).replace(/<\/script/gi, "<\\/script")}</script>`
    );
  }
  if (og.type === "product" && typeof og.priceAmount === "number") {
    const currency = escapeHtmlAttr(og.priceCurrency || "BDT");
    lines.push(
      `<meta property="product:price:amount" content="${escapeHtmlAttr(String(og.priceAmount))}" />`,
      `<meta property="product:price:currency" content="${currency}" />`
    );
    const jsonLd = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Product",
      name: og.imageAlt,
      description: og.description,
      image: [og.imageUrl],
      url: og.canonicalUrl,
      offers: {
        "@type": "Offer",
        price: og.priceAmount,
        priceCurrency: og.priceCurrency || "BDT",
        availability: og.availability || "https://schema.org/InStock",
        url: og.canonicalUrl
      }
    }).replace(/<\/script/gi, "<\\/script");
    lines.push(`<script type="application/ld+json">${jsonLd}</script>`);
  }
  return lines.join("\n    ");
}
function injectOgMetaIntoHtml(html, og) {
  const stripped = html.replace(/<title>[\s\S]*?<\/title>\s*/gi, "").replace(/<meta\s+name=["']description["'][^>]*>\s*/gi, "").replace(/<link\s+rel=["']canonical["'][^>]*>\s*/gi, "").replace(/<meta\s+property=["']og:[^"']+["'][^>]*>\s*/gi, "").replace(/<meta\s+property=["']article:[^"']+["'][^>]*>\s*/gi, "").replace(/<meta\s+property=["']product:[^"']+["'][^>]*>\s*/gi, "").replace(/<meta\s+name=["']twitter:[^"']+["'][^>]*>\s*/gi, "");
  const metaBlock = `
    ${buildMetaBlock(og)}
`;
  if (/<meta\s+charset=["'][^"']+["']\s*\/?>/i.test(stripped)) {
    return stripped.replace(
      /(<meta\s+charset=["'][^"']+["']\s*\/?>)/i,
      `$1${metaBlock}`
    );
  }
  if (/<head[^>]*>/i.test(stripped)) {
    return stripped.replace(/(<head[^>]*>)/i, `$1${metaBlock}`);
  }
  if (/<\/head>/i.test(stripped)) {
    return stripped.replace(/<\/head>/i, `${metaBlock}  </head>`);
  }
  return `${metaBlock}${stripped}`;
}
function readBuiltIndexHtml() {
  const candidates = [
    path3.resolve(process.cwd(), "dist", "index.html"),
    path3.resolve(process.cwd(), "index.html")
  ];
  for (const filePath of candidates) {
    try {
      if (fs3.existsSync(filePath)) {
        const content = fs3.readFileSync(filePath, "utf8");
        if (content.includes('<div id="root">')) {
          return content;
        }
      }
    } catch {
    }
  }
  return null;
}
function renderFallbackProductHtml(og, redirectUrl) {
  const safeRedirect = escapeHtmlAttr(redirectUrl);
  const jsRedirect = JSON.stringify(redirectUrl).replace(/<\/script/gi, "<\\/script");
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    ${buildMetaBlock(og)}
    <meta http-equiv="refresh" content="0;url=${safeRedirect}" />
  </head>
  <body>
    <p><a href="${safeRedirect}">Open ${escapeHtmlAttr(og.imageAlt)} on ${escapeHtmlAttr(og.siteName)}</a></p>
    <script>window.location.replace(${jsRedirect});</script>
  </body>
</html>`;
}

// server/oauthHelpers.ts
import crypto8 from "node:crypto";
var STATE_TTL_MS = 10 * 60 * 1e3;
var MAX_PENDING_STATES = 1e3;
var globalStore = globalThis;
var usedStates = globalStore.__gbOAuthUsedStates ??= /* @__PURE__ */ new Map();
var OAUTH_STATE_COOKIE_NAME = "oauth_state_nonce";
function getOAuthStateSecret() {
  const candidates = [
    process.env["SESSION_SECRET"],
    process.env["SUPABASE_SERVICE_ROLE_KEY"],
    process.env["GOOGLE_CLIENT_SECRET"],
    process.env["FACEBOOK_CLIENT_SECRET"]
  ];
  for (const c of candidates) {
    if (c && c.trim().length >= 8) {
      return crypto8.createHmac("sha256", "genie-bazar-oauth-state-v1").update(c.trim(), "utf8").digest("hex");
    }
  }
  if (!globalStore.__gbOAuthRuntimeSecret) {
    globalStore.__gbOAuthRuntimeSecret = crypto8.randomBytes(32).toString("hex");
  }
  return globalStore.__gbOAuthRuntimeSecret;
}
function hmacHex(value) {
  return crypto8.createHmac("sha256", getOAuthStateSecret()).update(value, "utf8").digest("hex");
}
function getOAuthAppUrl() {
  const explicit = process.env["APP_URL"]?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  const vercelProd = process.env["VERCEL_PROJECT_PRODUCTION_URL"]?.trim();
  if (vercelProd) {
    return vercelProd.startsWith("http") ? vercelProd.replace(/\/+$/, "") : `https://${vercelProd.replace(/\/+$/, "")}`;
  }
  const vercelUrl = process.env["VERCEL_URL"]?.trim();
  if (vercelUrl) {
    return vercelUrl.startsWith("http") ? vercelUrl.replace(/\/+$/, "") : `https://${vercelUrl.replace(/\/+$/, "")}`;
  }
  return "http://localhost:3000";
}
function getOAuthRedirectUri(provider) {
  return `${getOAuthAppUrl()}/auth/${provider}/callback`;
}
function isHttpsOAuthRequest(req) {
  if (req.secure) return true;
  const proto = String(req.headers["x-forwarded-proto"] || "").toLowerCase();
  if (proto.includes("https")) return true;
  if (process.env["VERCEL"]) return true;
  return getOAuthAppUrl().startsWith("https://");
}
function parseCookieValue(cookieHeader, name) {
  if (!cookieHeader) return void 0;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key !== name) continue;
    const rawVal = part.slice(idx + 1).trim();
    try {
      return decodeURIComponent(rawVal);
    } catch {
      return rawVal;
    }
  }
  return void 0;
}
function setOAuthStateCookie(req, res, nonce, provider) {
  const secure = isHttpsOAuthRequest(req);
  const attrs = [
    `${OAUTH_STATE_COOKIE_NAME}=${encodeURIComponent(nonce)}`,
    `Path=/auth/${provider}/callback`,
    "Max-Age=600",
    "HttpOnly",
    secure ? "SameSite=None" : "SameSite=Lax"
  ];
  if (secure) {
    attrs.push("Secure");
  }
  res.append("Set-Cookie", attrs.join("; "));
}
function clearOAuthStateCookie(req, res, provider) {
  const secure = isHttpsOAuthRequest(req);
  const attrs = [
    `${OAUTH_STATE_COOKIE_NAME}=`,
    `Path=/auth/${provider}/callback`,
    "Max-Age=0",
    "HttpOnly",
    secure ? "SameSite=None" : "SameSite=Lax"
  ];
  if (secure) {
    attrs.push("Secure");
  }
  res.append("Set-Cookie", attrs.join("; "));
}
function createOAuthState(provider) {
  const expiresAt = Date.now() + STATE_TTL_MS;
  const randomId = crypto8.randomBytes(16).toString("hex");
  const nonce = crypto8.randomBytes(24).toString("hex");
  const sig = hmacHex(`${provider}|${expiresAt}|${randomId}|${nonce}`);
  const state = `${expiresAt}.${randomId}.${sig}`;
  return { state, nonce };
}
function consumeOAuthState(incomingState, cookieNonce, expectedProvider) {
  if (!incomingState || !cookieNonce) return false;
  const now = Date.now();
  for (const [key, exp] of usedStates.entries()) {
    if (exp <= now) usedStates.delete(key);
  }
  if (usedStates.has(incomingState)) return false;
  const parts = incomingState.split(".");
  if (parts.length !== 3) return false;
  const [expRaw, randomId, sig] = parts;
  const expiresAt = Number(expRaw);
  if (!Number.isFinite(expiresAt) || expiresAt <= now) return false;
  if (!/^[a-f0-9]{32}$/.test(randomId) || !/^[a-f0-9]{64}$/.test(sig)) return false;
  const expectedSig = hmacHex(`${expectedProvider}|${expRaw}|${randomId}|${cookieNonce}`);
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  const actualBuf = Buffer.from(sig, "utf8");
  if (expectedBuf.length !== actualBuf.length || !crypto8.timingSafeEqual(expectedBuf, actualBuf)) {
    return false;
  }
  while (usedStates.size >= MAX_PENDING_STATES) {
    const oldestKey = usedStates.keys().next().value;
    if (!oldestKey) break;
    usedStates.delete(oldestKey);
  }
  usedStates.set(incomingState, expiresAt);
  return true;
}
function getOAuthProviderStatus() {
  return {
    google: {
      configured: Boolean(
        process.env["GOOGLE_CLIENT_ID"]?.trim() && process.env["GOOGLE_CLIENT_SECRET"]?.trim()
      )
    },
    facebook: {
      configured: Boolean(
        process.env["FACEBOOK_CLIENT_ID"]?.trim() && process.env["FACEBOOK_CLIENT_SECRET"]?.trim()
      )
    }
  };
}
function renderOAuthCallbackHtml(success, provider, errorMessage) {
  const payload = success ? { type: "OAUTH_AUTH_SUCCESS", provider } : {
    type: "OAUTH_AUTH_ERROR",
    provider,
    error: errorMessage || "Authentication failed"
  };
  const safeJson = JSON.stringify(payload).replace(/</g, "\\u003c");
  const statusText = success ? "Sign in successful. This window will close automatically." : "Sign in could not be completed. You can close this window and try again.";
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>GENIE BAZAR Sign In</title>
  </head>
  <body style="font-family:system-ui,-apple-system,sans-serif;padding:24px;text-align:center;color:#003B24;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/?view=account';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}

// server/app.ts
var analyticsEvents = new EventEmitter();
analyticsEvents.setMaxListeners(100);
function asyncHandler2(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
function cleanAnalyticsId(raw) {
  if (typeof raw !== "string") return "";
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  return cleaned.slice(0, 64);
}
function cleanAnalyticsText(raw, maxLen = 64) {
  if (typeof raw !== "string") return "";
  return raw.trim().slice(0, maxLen);
}
function cleanDeviceType(raw) {
  if (raw === "mobile" || raw === "tablet") return raw;
  return "desktop";
}
function sanitizeLinkUrl(raw, allowAnchor = true) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (allowAnchor && trimmed.startsWith("#")) return trimmed;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    return "";
  }
  return "";
}
var MIME_TO_EXT = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif"
};
var upload = multer2({
  storage: multer2.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (MIME_TO_EXT[file.mimetype.toLowerCase()]) {
      cb(null, true);
    } else {
      cb(new Error("Only JPG, PNG, WebP, and GIF images are supported."));
    }
  }
});
function generateOrderCode() {
  const now = /* @__PURE__ */ new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const suffix = crypto9.randomInt(1e3, 9999);
  return `GB-${yy}${mm}-${suffix}`;
}
function createApp() {
  const app2 = express();
  app2.set("trust proxy", 1);
  app2.use(express.json({ limit: "2mb" }));
  app2.use(express.urlencoded({ extended: true }));
  app2.use("/uploads", express.static(UPLOADS_DIR, { maxAge: "7d" }));
  app2.use("/api/uploads", express.static(UPLOADS_DIR, { maxAge: "7d" }));
  app2.get(
    "/api/health",
    asyncHandler2(async (_req, res) => {
      const info = await getPersistenceInfo(true);
      res.json({
        ok: true,
        storageProvider: info.storageProvider,
        supabaseConfigured: info.supabaseConfigured,
        schemaPending: info.schemaPending,
        schemaDiagnostic: info.schemaDiagnostic
      });
    })
  );
  const isValidImageBuffer = (buf) => {
    if (!buf || buf.length < 12) return false;
    if (buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71 && buf[4] === 13 && buf[5] === 10 && buf[6] === 26 && buf[7] === 10) {
      return true;
    }
    if (buf[0] === 255 && buf[1] === 216 && buf[2] === 255) {
      return true;
    }
    const header6 = buf.slice(0, 6).toString("ascii");
    if (header6 === "GIF87a" || header6 === "GIF89a") {
      return true;
    }
    if (buf.slice(0, 4).toString("ascii") === "RIFF" && buf.slice(8, 12).toString("ascii") === "WEBP") {
      return true;
    }
    return false;
  };
  app2.get(
    "/api/media/:id",
    asyncHandler2(async (req, res) => {
      const id = String(req.params.id || "").trim();
      if (!/^[a-zA-Z0-9._-]{1,120}$/.test(id)) {
        res.status(400).json({ error: "Invalid media ID" });
        return;
      }
      const asset = await getMediaAsset3(id);
      if (!asset) {
        res.setHeader("Cache-Control", "no-store");
        res.status(404).json({ error: "Image not found" });
        return;
      }
      if (!isValidImageBuffer(asset.data) && !isValidVideoBuffer(asset.data)) {
        res.setHeader("Cache-Control", "no-store");
        res.status(404).json({ error: "Corrupted or invalid media asset" });
        return;
      }
      res.setHeader("Content-Type", asset.mimeType);
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      if (isValidVideoBuffer(asset.data)) {
        const totalSize = asset.data.length;
        res.setHeader("Accept-Ranges", "bytes");
        const range = req.headers.range;
        if (range) {
          const match = /bytes=(\d+)-(\d*)/.exec(range);
          if (match) {
            const start = Math.min(Number(match[1]), totalSize - 1);
            const end = match[2] ? Math.min(Number(match[2]), totalSize - 1) : totalSize - 1;
            if (start <= end && start >= 0) {
              res.status(206);
              res.setHeader("Content-Range", `bytes ${start}-${end}/${totalSize}`);
              res.setHeader("Content-Length", String(end - start + 1));
              res.send(asset.data.subarray(start, end + 1));
              return;
            }
          }
        }
        res.setHeader("Content-Length", String(totalSize));
      }
      res.send(asset.data);
    })
  );
  app2.use("/api", async (req, _res, next) => {
    if (req.path === "/health" || req.path.startsWith("/media/") || req.path === "/analytics/stream") {
      next();
      return;
    }
    try {
      await syncBeforeRead();
      next();
    } catch (err) {
      next(err);
    }
  });
  app2.get(
    "/api/app/release",
    asyncHandler2(async (req, res) => {
      const adminSettings = await getAdminSettings3();
      const configuredRepo = adminSettings.github_releases_repo || "";
      const forceRefresh = req.query.refresh === "1";
      const info = await getPublicAppReleaseInfo(configuredRepo, forceRefresh);
      res.setHeader("Cache-Control", "no-store");
      res.json(info);
    })
  );
  app2.get(
    "/api/app/download",
    asyncHandler2(async (_req, res) => {
      const adminSettings = await getAdminSettings3();
      const configuredRepo = adminSettings.github_releases_repo || "";
      await streamLatestApkDownload(configuredRepo, res);
    })
  );
  const broadcastAnalytics = async () => {
    try {
      const summary = await getPublicAnalyticsSummary3();
      analyticsEvents.emit("update", summary);
    } catch {
    }
  };
  app2.get(
    "/api/analytics/public",
    asyncHandler2(async (_req, res) => {
      const summary = await getPublicAnalyticsSummary3();
      res.json({ summary });
    })
  );
  app2.get("/api/analytics/stream", async (req, res) => {
    if (process.env.VERCEL) {
      res.status(204).end();
      return;
    }
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();
    const sendSummary = async (summary) => {
      try {
        const payload = summary || await getPublicAnalyticsSummary3();
        if (!res.writableEnded) {
          res.write(`event: summary
data: ${JSON.stringify(payload)}

`);
        }
      } catch {
      }
    };
    void sendSummary();
    const onUpdate = (summary) => {
      void sendSummary(summary);
    };
    analyticsEvents.on("update", onUpdate);
    const keepAlive = setInterval(() => {
      if (!res.writableEnded) {
        res.write(": keepalive\n\n");
      }
    }, 25e3);
    req.on("close", () => {
      clearInterval(keepAlive);
      analyticsEvents.off("update", onUpdate);
    });
  });
  app2.post(
    "/api/analytics/heartbeat",
    express.text({ type: "text/plain", limit: "32kb" }),
    asyncHandler2(async (req, res) => {
      let body = {};
      if (typeof req.body === "string") {
        try {
          body = JSON.parse(req.body);
        } catch {
          body = {};
        }
      } else if (req.body && typeof req.body === "object") {
        body = req.body;
      }
      const visitorId = cleanAnalyticsId(body.visitor_id);
      const sessionId = cleanAnalyticsId(body.session_id);
      if (!visitorId || !sessionId) {
        res.status(400).json({ error: "Invalid visitor session." });
        return;
      }
      const currentView = cleanAnalyticsText(body.current_view || "home", 32) || "home";
      const currentGame = cleanAnalyticsText(body.current_game || "", 64);
      const deviceType = cleanDeviceType(body.device_type);
      const isOnline = body.is_online !== false;
      await recordVisitorHeartbeat3({
        visitorId,
        sessionId,
        currentView,
        currentGame,
        deviceType,
        isOnline
      });
      if (!isOnline) {
        await persistAfterWrite();
      }
      void broadcastAnalytics();
      const summary = await getPublicAnalyticsSummary3();
      res.json({ summary });
    })
  );
  app2.post(
    "/api/analytics/pageview",
    asyncHandler2(async (req, res) => {
      const body = req.body || {};
      const visitorId = cleanAnalyticsId(body.visitor_id);
      const sessionId = cleanAnalyticsId(body.session_id);
      if (!visitorId || !sessionId) {
        res.status(400).json({ error: "Invalid visitor session." });
        return;
      }
      const viewName = cleanAnalyticsText(body.view_name || "home", 32) || "home";
      const pathDetail = cleanAnalyticsText(body.path_detail || "", 80);
      const deviceType = cleanDeviceType(body.device_type);
      await recordPageView3({
        visitorId,
        sessionId,
        viewName,
        pathDetail,
        deviceType
      });
      void broadcastAnalytics();
      const summary = await getPublicAnalyticsSummary3();
      res.json({ summary });
    })
  );
  app2.post(
    "/api/analytics/gameplay",
    asyncHandler2(async (req, res) => {
      const body = req.body || {};
      const visitorId = cleanAnalyticsId(body.visitor_id);
      const sessionId = cleanAnalyticsId(body.session_id);
      const gameId = cleanAnalyticsText(body.game_id, 40);
      const gameMeta = GAMING_ZONE_GAMES.find((g) => g.id === gameId);
      if (!visitorId || !sessionId || !gameMeta) {
        res.status(400).json({ error: "Invalid gameplay payload." });
        return;
      }
      const score = Number.isFinite(Number(body.score)) ? Number(body.score) : 0;
      const durationSeconds = Number.isFinite(Number(body.duration_seconds)) ? Number(body.duration_seconds) : 0;
      const completed = Boolean(body.completed);
      const deviceType = cleanDeviceType(body.device_type);
      await recordGamePlay3({
        visitorId,
        sessionId,
        gameId: gameMeta.id,
        gameName: gameMeta.name,
        score,
        durationSeconds,
        completed,
        deviceType
      });
      void broadcastAnalytics();
      const summary = await getPublicAnalyticsSummary3();
      res.json({ summary });
    })
  );
  app2.get(
    "/api/storefront",
    asyncHandler2(async (_req, res) => {
      const [settings, categories, heroSlides, promoSlides, products] = await Promise.all([
        getPublicSettings3(),
        listCategories3(true),
        listHeroSlides3(true),
        listPromoSlides3(true),
        listProducts3(true)
      ]);
      res.json({
        settings,
        categories,
        heroSlides,
        promoSlides,
        products
      });
    })
  );
  app2.get(
    "/api/products/:id",
    asyncHandler2(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Invalid product ID" });
        return;
      }
      const product = await getProductById3(id, true);
      if (!product || !product.is_active) {
        res.status(404).json({ error: "Product not found" });
        return;
      }
      const allActive = await listProducts3(true);
      const related = allActive.filter((p) => p.id !== product.id).sort((a, b) => {
        const aMatch = a.category_id === product.category_id ? 1 : 0;
        const bMatch = b.category_id === product.category_id ? 1 : 0;
        return bMatch - aMatch;
      }).slice(0, 4);
      res.json({ product, related });
    })
  );
  app2.post(
    "/api/orders",
    asyncHandler2(async (req, res) => {
      const body = req.body || {};
      const customerName = typeof body.customer_name === "string" ? body.customer_name.trim() : "";
      const customerPhone = typeof body.customer_phone === "string" ? body.customer_phone.trim() : "";
      const deliveryAddress = typeof body.delivery_address === "string" ? body.delivery_address.trim() : "";
      const orderNotes = typeof body.order_notes === "string" ? body.order_notes.trim() : "";
      const rawItems = Array.isArray(body.items) ? body.items : [];
      if (customerName.length < 2) {
        res.status(400).json({ error: "Please enter your full name." });
        return;
      }
      const normalized = normalizePhone(customerPhone);
      if (normalized.length < 6) {
        res.status(400).json({ error: "Please enter a valid phone number." });
        return;
      }
      if (deliveryAddress.length < 5) {
        res.status(400).json({ error: "Please enter your full delivery address." });
        return;
      }
      if (rawItems.length === 0) {
        res.status(400).json({ error: "Your cart is empty." });
        return;
      }
      const mergedByProduct = /* @__PURE__ */ new Map();
      for (const item of rawItems) {
        const pid = Number(item?.product_id);
        const qty = Number(item?.quantity);
        if (!Number.isInteger(pid) || pid <= 0 || !Number.isInteger(qty) || qty <= 0 || qty > 99) {
          res.status(400).json({ error: "Invalid cart item quantity." });
          return;
        }
        const combined = (mergedByProduct.get(pid) || 0) + qty;
        if (combined > 99) {
          res.status(400).json({ error: "Maximum 99 units allowed per product." });
          return;
        }
        mergedByProduct.set(pid, combined);
      }
      const parsedItems = Array.from(mergedByProduct.entries()).map(
        ([product_id, quantity]) => ({ product_id, quantity })
      );
      try {
        const settings = await getPublicSettings3();
        const signedInCustomer = await getAuthenticatedCustomerState(req);
        const requestedRedeemPoints = Math.floor(Number(body.redeem_points || 0));
        const referralCode = typeof body.referral_code === "string" ? body.referral_code.trim().toUpperCase() : "";
        let approvedRedeem = { eligible: false, usable_points: 0, discount_amount: 0 };
        let finalNotes = orderNotes;
        if (requestedRedeemPoints > 0) {
          if (!signedInCustomer?.customer) {
            res.status(401).json({ error: "Sign in required to redeem GENIE REWARDS points." });
            return;
          }
          const allProducts = await listProducts3(true);
          const prodMap = new Map(allProducts.map((p) => [p.id, p]));
          let estSubtotal = 0;
          for (const item of parsedItems) {
            const p = prodMap.get(item.product_id);
            if (p) estSubtotal += Number(p.price || 0) * item.quantity;
          }
          const preview = await previewPointsRedemption(
            signedInCustomer.customer.id,
            requestedRedeemPoints,
            estSubtotal
          );
          if (!preview.eligible) {
            res.status(400).json({ error: preview.reason || "Unable to redeem points for this order." });
            return;
          }
          approvedRedeem = preview;
          const redeemNote = `[GENIE REWARDS: -${preview.usable_points} pts = -${settings.currency_symbol}${preview.discount_amount.toFixed(2)} discount]`;
          finalNotes = finalNotes ? `${finalNotes}
${redeemNote}` : redeemNote;
        }
        const order = await createOrder2({
          orderCodeGenerator: generateOrderCode,
          customerName,
          customerPhone,
          normalizedPhone: normalized,
          deliveryAddress,
          orderNotes: finalNotes,
          items: parsedItems,
          deliveryFee: settings.delivery_fee,
          freeDeliveryThreshold: settings.free_delivery_threshold
        });
        if (signedInCustomer?.customer) {
          await linkOrderToCustomer(order.id, signedInCustomer.customer);
          if (approvedRedeem.eligible && approvedRedeem.usable_points > 0) {
            await commitOrderPointsRedemption(
              signedInCustomer.customer,
              order,
              approvedRedeem.usable_points,
              approvedRedeem.discount_amount
            );
          }
        }
        let referralStatus = null;
        if (referralCode) {
          referralStatus = await attachReferralToOrder(
            order,
            signedInCustomer?.customer || null,
            referralCode
          );
        }
        const whatsappRaw = await getWhatsAppNumber3();
        const whatsappDigits = whatsappRaw.replace(/[^\d]/g, "");
        let whatsappUrl = "";
        if (whatsappDigits) {
          const itemLines = order.items.map(
            (i) => `- ${i.product_name} x${i.quantity} (${settings.currency_symbol}${i.line_total})`
          ).join("\n");
          const payableAfterPts = approvedRedeem.eligible ? Math.max(0, order.total_amount - approvedRedeem.discount_amount) : order.total_amount;
          const message = [
            `Hello ${settings.site_name}, I have placed an order:`,
            `Order ID: ${order.order_code}`,
            `Name: ${order.customer_name}`,
            `Phone: ${order.customer_phone}`,
            `Address: ${order.delivery_address}`,
            `Items:
${itemLines}`,
            approvedRedeem.eligible ? `GENIE REWARDS Discount: -${settings.currency_symbol}${approvedRedeem.discount_amount.toFixed(2)} (${approvedRedeem.usable_points} pts)` : "",
            `Total: ${settings.currency_symbol}${payableAfterPts.toFixed(2)}`
          ].filter(Boolean).join("\n\n");
          whatsappUrl = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
            message
          )}`;
        }
        res.status(201).json({
          order,
          whatsapp_number: whatsappRaw,
          whatsapp_url: whatsappUrl,
          rewards_redeemed: approvedRedeem.eligible ? approvedRedeem : null,
          referral_status: referralStatus
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unable to place order.";
        const statusCode = message.includes("not created yet") ? 503 : 400;
        res.status(statusCode).json({ error: message });
      }
    })
  );
  app2.post(
    "/api/orders/track",
    asyncHandler2(async (req, res) => {
      const orderCode = typeof req.body?.order_code === "string" ? req.body.order_code : "";
      const phone = typeof req.body?.phone === "string" ? req.body.phone : "";
      if (!orderCode.trim() || !phone.trim()) {
        res.status(400).json({
          error: "Both Order ID and the phone number used at checkout are required."
        });
        return;
      }
      const order = await trackOrderVerified3(orderCode, phone);
      if (!order) {
        res.status(404).json({
          error: "No matching order found. Please verify your Order ID and phone number."
        });
        return;
      }
      res.json({ order });
    })
  );
  app2.post(
    "/api/gaming/verify-unlock",
    asyncHandler2(async (req, res) => {
      const orderCode = typeof req.body?.order_code === "string" ? req.body.order_code.trim() : "";
      if (orderCode.length < 4) {
        res.status(400).json({
          error: "Please enter a valid Order ID received after ordering a product."
        });
        return;
      }
      const result = await verifyOrderForGaming3(orderCode);
      if (!result) {
        res.status(404).json({
          error: "Order ID not found. Place an order in the shop to get an Order ID and unlock 3 days of Gaming Zone access."
        });
        return;
      }
      if (!result.valid) {
        res.status(403).json({
          error: "This Order ID was cancelled and cannot unlock Gaming Zone."
        });
        return;
      }
      res.json({
        valid: true,
        order_code: result.order_code,
        unlock_days: 3
      });
    })
  );
  app2.get(
    "/api/admin/auth/status",
    asyncHandler2(async (_req, res) => {
      const info = await getPersistenceInfo(true);
      const needsBootstrap = await needsAdminBootstrap3();
      res.json({
        needsBootstrap,
        envConfigured: isEnvAdminConfigured(),
        ephemeral: info.ephemeral,
        storageProvider: info.storageProvider,
        supabaseConfigured: info.supabaseConfigured,
        supabaseServiceRoleConfigured: info.supabaseServiceRoleConfigured,
        schemaPending: info.schemaPending
      });
    })
  );
  app2.post(
    "/api/admin/bootstrap",
    asyncHandler2(async (req, res) => {
      const allowed = await needsAdminBootstrap3();
      if (!allowed) {
        const info = await getPersistenceInfo(true);
        res.status(403).json({
          error: info.supabaseConfigured && !info.supabaseServiceRoleConfigured ? "Server database credentials (SUPABASE_SERVICE_ROLE_KEY) must be configured before initializing admin." : "Admin account is already initialized."
        });
        return;
      }
      const email = typeof req.body?.email === "string" ? req.body.email.trim() : "";
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: "Please enter a valid admin email address." });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: "Password must be at least 8 characters long." });
        return;
      }
      try {
        const result = await bootstrapFirstAdmin3(email, password);
        res.status(201).json(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Bootstrap failed.";
        res.status(400).json({ error: message });
      }
    })
  );
  app2.post(
    "/api/admin/login",
    asyncHandler2(async (req, res) => {
      const email = typeof req.body?.email === "string" ? req.body.email : "";
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      if (!email.trim() || !password) {
        res.status(400).json({ error: "Email and password are required." });
        return;
      }
      const session = await authenticateAdmin3(email, password);
      if (!session) {
        res.status(401).json({ error: "Invalid email or password." });
        return;
      }
      res.json(session);
    })
  );
  app2.post(
    "/api/admin/forgot-password",
    asyncHandler2(async (req, res) => {
      if (isEnvAdminConfigured()) {
        res.status(400).json({
          error: "Admin credentials are managed via server environment Secrets. Update ADMIN_PASSWORD in your environment settings."
        });
        return;
      }
      const email = typeof req.body?.email === "string" ? req.body.email : "";
      const recoveryKey = typeof req.body?.recovery_key === "string" ? req.body.recovery_key : "";
      if (!email.trim() || !recoveryKey.trim()) {
        res.status(400).json({ error: "Admin email and Master Recovery Key are required." });
        return;
      }
      const resetToken = await startPasswordReset3(email, recoveryKey);
      if (!resetToken) {
        res.status(401).json({ error: "Invalid email or Master Recovery Key." });
        return;
      }
      res.json({ resetToken });
    })
  );
  app2.post(
    "/api/admin/reset-password",
    asyncHandler2(async (req, res) => {
      if (isEnvAdminConfigured()) {
        res.status(400).json({ error: "Managed by environment secrets." });
        return;
      }
      const email = typeof req.body?.email === "string" ? req.body.email : "";
      const resetToken = typeof req.body?.reset_token === "string" ? req.body.reset_token : "";
      const newPassword = typeof req.body?.new_password === "string" ? req.body.new_password : "";
      if (newPassword.length < 8) {
        res.status(400).json({ error: "New password must be at least 8 characters long." });
        return;
      }
      const ok = await completePasswordReset3(email, resetToken, newPassword);
      if (!ok) {
        res.status(400).json({ error: "Reset token is invalid or has expired." });
        return;
      }
      res.json({ ok: true });
    })
  );
  app2.get("/api/admin/me", requireAdmin2, (req, res) => {
    res.json({ admin: req.admin });
  });
  app2.post(
    "/api/admin/change-password",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      if (req.admin?.mode === "env") {
        res.status(400).json({
          error: "Credentials managed by server Secrets cannot be changed from UI."
        });
        return;
      }
      const currentPassword = typeof req.body?.current_password === "string" ? req.body.current_password : "";
      const newPassword = typeof req.body?.new_password === "string" ? req.body.new_password : "";
      if (newPassword.length < 8) {
        res.status(400).json({ error: "New password must be at least 8 characters." });
        return;
      }
      const ok = await changeAdminPassword3(
        req.admin.id,
        currentPassword,
        newPassword
      );
      if (!ok) {
        res.status(401).json({ error: "Current password is incorrect." });
        return;
      }
      const reAuth = await authenticateAdmin3(req.admin.email, newPassword);
      res.json({ ok: true, token: reAuth?.token || "" });
    })
  );
  app2.post(
    "/api/admin/rotate-recovery-key",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      if (req.admin?.mode === "env") {
        res.status(400).json({ error: "Not available in environment-managed mode." });
        return;
      }
      const recoveryKey = await rotateRecoveryKey3(req.admin.id);
      if (!recoveryKey) {
        res.status(404).json({ error: "Admin account not found." });
        return;
      }
      res.json({ recoveryKey });
    })
  );
  app2.post("/api/admin/upload", requireAdmin2, (req, res) => {
    upload.single("image")(req, res, async (err) => {
      if (err) {
        res.status(400).json({ error: err.message || "Image upload failed." });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: "No image file provided." });
        return;
      }
      if (!isValidImageBuffer(req.file.buffer)) {
        res.status(400).json({
          error: "The selected file is not a valid PNG, JPG, GIF, or WebP image (it may be corrupted or an HTML webpage saved as an image). Please select a real image file."
        });
        return;
      }
      try {
        const ext = MIME_TO_EXT[req.file.mimetype.toLowerCase()] || ".jpg";
        const mediaId = `${crypto9.randomUUID()}${ext}`;
        await saveMediaAsset3(mediaId, req.file.mimetype, req.file.buffer);
        const usingSupabase = await canUseSupabase();
        if (!process.env.VERCEL && !usingSupabase) {
          fs4.writeFileSync(path4.resolve(UPLOADS_DIR, mediaId), req.file.buffer);
        }
        res.json({ url: `/api/media/${mediaId}` });
      } catch (saveErr) {
        res.status(500).json({
          error: saveErr instanceof Error ? saveErr.message : "Unable to save image."
        });
      }
    });
  });
  app2.get(
    "/api/admin/overview",
    requireAdmin2,
    asyncHandler2(async (_req, res) => {
      const [
        stats,
        settings,
        categories,
        heroSlides,
        promoSlides,
        products,
        orders,
        customers,
        analyticsSummary,
        customerRegistry
      ] = await Promise.all([
        getAdminStats3(),
        getAdminSettings3(),
        listCategories3(false),
        listHeroSlides3(false),
        listPromoSlides3(false),
        listProducts3(false),
        listAllOrders3(),
        listCustomers3(),
        getPublicAnalyticsSummary3(),
        getAdminRegisteredCustomersAndSubscribers()
      ]);
      const persistence = await getPersistenceInfo(true);
      res.json({
        stats,
        settings,
        categories,
        heroSlides,
        promoSlides,
        products,
        orders,
        customers,
        analyticsSummary,
        registeredCustomers: customerRegistry.registeredCustomers,
        newsletterSubscribers: customerRegistry.newsletterSubscribers,
        emailLogs: customerRegistry.emailLogs,
        emailService: customerRegistry.emailService,
        customerSchemaTablesReady: customerRegistry.customerSchemaTablesReady,
        persistenceMode: persistence.persistenceMode,
        storageProvider: persistence.storageProvider,
        schemaPending: persistence.schemaPending,
        schemaDiagnostic: persistence.schemaDiagnostic
      });
    })
  );
  app2.get(
    "/api/admin/supabase-schema",
    requireAdmin2,
    asyncHandler2(async (_req, res) => {
      const schemaPath = path4.resolve(process.cwd(), "supabase", "schema.sql");
      if (!fs4.existsSync(schemaPath)) {
        res.status(404).json({ error: "Schema file not found." });
        return;
      }
      const sql = fs4.readFileSync(schemaPath, "utf8");
      res.json({ sql });
    })
  );
  app2.get(
    "/api/admin/analytics",
    requireAdmin2,
    asyncHandler2(async (_req, res) => {
      const payload = await getAdminAnalytics3();
      res.json(payload);
    })
  );
  app2.post(
    "/api/admin/analytics/reset-views",
    requireAdmin2,
    asyncHandler2(async (_req, res) => {
      const resetAt = await resetViewCounter3();
      void broadcastAnalytics();
      const analytics = await getAdminAnalytics3();
      res.json({ reset_at: resetAt, analytics });
    })
  );
  app2.get(
    "/api/admin/settings",
    requireAdmin2,
    asyncHandler2(async (_req, res) => {
      const settings = await getAdminSettings3();
      res.json({ settings });
    })
  );
  app2.put(
    "/api/admin/settings",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const b = req.body || {};
      if (typeof b.currency_symbol === "string" && /^[\d.,+\-\s]+$/.test(b.currency_symbol.trim()) && b.currency_symbol.trim().length > 0) {
        res.status(400).json({
          error: "Currency Symbol must be a currency sign (such as \u09F3, BDT, or $), not a number."
        });
        return;
      }
      const next = await updateSettings3({
        site_name: typeof b.site_name === "string" ? b.site_name.trim() || "GENIE BAZAR" : void 0,
        site_logo: typeof b.site_logo === "string" ? sanitizeLinkUrl(b.site_logo, false) : void 0,
        announcement_enabled: b.announcement_enabled !== void 0 ? Boolean(b.announcement_enabled) : void 0,
        announcement_text: typeof b.announcement_text === "string" ? b.announcement_text.trim() : void 0,
        whatsapp_number: typeof b.whatsapp_number === "string" ? b.whatsapp_number.trim() : void 0,
        contact_email: typeof b.contact_email === "string" ? b.contact_email.trim() : void 0,
        contact_phone: typeof b.contact_phone === "string" ? b.contact_phone.trim() : void 0,
        contact_address: typeof b.contact_address === "string" ? b.contact_address.trim() : void 0,
        about_text: typeof b.about_text === "string" ? b.about_text.trim() : void 0,
        support_hours: typeof b.support_hours === "string" ? b.support_hours.trim() : void 0,
        copyright_text: typeof b.copyright_text === "string" ? b.copyright_text.trim() : void 0,
        currency_symbol: typeof b.currency_symbol === "string" ? b.currency_symbol.trim() || "\u09F3" : void 0,
        delivery_fee: b.delivery_fee !== void 0 ? Math.max(0, Number(b.delivery_fee) || 0) : void 0,
        free_delivery_threshold: b.free_delivery_threshold !== void 0 ? Math.max(0, Number(b.free_delivery_threshold) || 0) : void 0,
        gaming_zone_locked: b.gaming_zone_locked !== void 0 ? Boolean(b.gaming_zone_locked) : void 0,
        github_releases_repo: typeof b.github_releases_repo === "string" ? (() => {
          if (!isValidGitHubRepo(b.github_releases_repo)) {
            throw Object.assign(
              new Error(
                "GitHub Releases repository must use the format owner/repo (for example: yourname/genie-bazar-app)."
              ),
              { status: 400 }
            );
          }
          return normalizeGitHubRepo(b.github_releases_repo);
        })() : void 0
      });
      if (typeof b.github_releases_repo === "string") {
        clearAppReleaseCache();
      }
      const publicSettings = await getPublicSettings3();
      res.json({ settings: next, publicSettings });
    })
  );
  app2.post(
    "/api/admin/categories",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
      const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
      const isActive = req.body?.is_active !== false;
      if (!name) {
        res.status(400).json({ error: "Category name is required." });
        return;
      }
      const categories = await createCategory2(name, description, isActive);
      res.status(201).json({ categories });
    })
  );
  app2.put(
    "/api/admin/categories/:id",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const id = Number(req.params.id);
      const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
      const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
      const isActive = req.body?.is_active !== false;
      if (!Number.isInteger(id) || !name) {
        res.status(400).json({ error: "Valid category ID and name are required." });
        return;
      }
      const categories = await updateCategory2(id, name, description, isActive);
      res.json({ categories });
    })
  );
  app2.delete(
    "/api/admin/categories/:id",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const id = Number(req.params.id);
      const categories = await deleteCategory2(id);
      res.json({ categories });
    })
  );
  app2.post(
    "/api/admin/hero-slides",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const b = req.body || {};
      const title = typeof b.title === "string" ? b.title.trim() : "";
      const description = typeof b.description === "string" ? b.description.trim() : "";
      const imageUrl = sanitizeLinkUrl(b.image_url, false);
      const buttonText = typeof b.button_text === "string" ? b.button_text.trim() : "";
      const buttonLink = sanitizeLinkUrl(b.button_link, true);
      const isActive = b.is_active !== false;
      if (!title || !imageUrl) {
        res.status(400).json({ error: "Slide heading and image are required." });
        return;
      }
      const heroSlides = await createHeroSlide2({
        title,
        description,
        image_url: imageUrl,
        button_text: buttonText,
        button_link: buttonLink,
        is_active: isActive
      });
      res.status(201).json({ heroSlides });
    })
  );
  app2.put(
    "/api/admin/hero-slides/:id",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const id = Number(req.params.id);
      const b = req.body || {};
      const title = typeof b.title === "string" ? b.title.trim() : "";
      const description = typeof b.description === "string" ? b.description.trim() : "";
      const imageUrl = sanitizeLinkUrl(b.image_url, false);
      const buttonText = typeof b.button_text === "string" ? b.button_text.trim() : "";
      const buttonLink = sanitizeLinkUrl(b.button_link, true);
      const isActive = b.is_active !== false;
      if (!Number.isInteger(id) || !title || !imageUrl) {
        res.status(400).json({ error: "Valid slide ID, heading, and image are required." });
        return;
      }
      const heroSlides = await updateHeroSlide2(id, {
        title,
        description,
        image_url: imageUrl,
        button_text: buttonText,
        button_link: buttonLink,
        is_active: isActive
      });
      res.json({ heroSlides });
    })
  );
  app2.delete(
    "/api/admin/hero-slides/:id",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const heroSlides = await deleteHeroSlide2(Number(req.params.id));
      res.json({ heroSlides });
    })
  );
  app2.post(
    "/api/admin/hero-slides/reorder",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
      const heroSlides = await reorderHeroSlides2(ids);
      res.json({ heroSlides });
    })
  );
  app2.post(
    "/api/admin/promo-slides",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const b = req.body || {};
      const title = typeof b.title === "string" ? b.title.trim() : "";
      const subtitle = typeof b.subtitle === "string" ? b.subtitle.trim() : "";
      const imageUrl = sanitizeLinkUrl(b.image_url, false);
      const linkUrl = sanitizeLinkUrl(b.link_url, true);
      const linkText = typeof b.link_text === "string" ? b.link_text.trim() : "";
      const isActive = b.is_active !== false;
      if (!title || !imageUrl) {
        res.status(400).json({ error: "Promo title and image are required." });
        return;
      }
      const promoSlides = await createPromoSlide2({
        title,
        subtitle,
        image_url: imageUrl,
        link_url: linkUrl,
        link_text: linkText,
        is_active: isActive
      });
      res.status(201).json({ promoSlides });
    })
  );
  app2.put(
    "/api/admin/promo-slides/:id",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const id = Number(req.params.id);
      const b = req.body || {};
      const title = typeof b.title === "string" ? b.title.trim() : "";
      const subtitle = typeof b.subtitle === "string" ? b.subtitle.trim() : "";
      const imageUrl = sanitizeLinkUrl(b.image_url, false);
      const linkUrl = sanitizeLinkUrl(b.link_url, true);
      const linkText = typeof b.link_text === "string" ? b.link_text.trim() : "";
      const isActive = b.is_active !== false;
      if (!Number.isInteger(id) || !title || !imageUrl) {
        res.status(400).json({ error: "Valid promo ID, title, and image are required." });
        return;
      }
      const promoSlides = await updatePromoSlide2(id, {
        title,
        subtitle,
        image_url: imageUrl,
        link_url: linkUrl,
        link_text: linkText,
        is_active: isActive
      });
      res.json({ promoSlides });
    })
  );
  app2.delete(
    "/api/admin/promo-slides/:id",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const promoSlides = await deletePromoSlide2(Number(req.params.id));
      res.json({ promoSlides });
    })
  );
  app2.post(
    "/api/admin/promo-slides/reorder",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
      const promoSlides = await reorderPromoSlides2(ids);
      res.json({ promoSlides });
    })
  );
  app2.post(
    "/api/admin/products",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const b = req.body || {};
      const name = typeof b.name === "string" ? b.name.trim() : "";
      const categoryId = b.category_id ? Number(b.category_id) : null;
      const price = Number(b.price);
      const compareAtPrice = b.compare_at_price !== null && b.compare_at_price !== void 0 && b.compare_at_price !== "" ? Number(b.compare_at_price) : null;
      const description = typeof b.description === "string" ? b.description.trim() : "";
      const details = Array.isArray(b.details) ? b.details.map((d) => String(d).trim()).filter(Boolean) : [];
      const images = Array.isArray(b.images) ? b.images.map((img) => sanitizeLinkUrl(img, false)).filter(Boolean) : [];
      const stock = Math.max(0, Math.floor(Number(b.stock) || 0));
      const productType = b.product_type === "external" ? "external" : "direct";
      const externalUrl = sanitizeLinkUrl(b.external_url, false);
      const isFeatured = b.is_featured !== false;
      const isActive = b.is_active !== false;
      if (!name || !Number.isFinite(price) || price < 0) {
        res.status(400).json({ error: "Product name and valid price are required." });
        return;
      }
      if (productType === "external" && !externalUrl) {
        res.status(400).json({
          error: "External products require a valid http/https destination link."
        });
        return;
      }
      const result = await createProduct2({
        name,
        category_id: categoryId,
        price,
        compare_at_price: compareAtPrice,
        description,
        details,
        images,
        stock,
        product_type: productType,
        external_url: externalUrl,
        is_featured: isFeatured,
        is_active: isActive
      });
      const createdProduct = result.products.filter((p) => p.name === name).sort((a, b2) => b2.id - a.id)[0];
      const appUrl = resolveAppUrl(
        req.headers.origin || `${req.protocol}://${req.headers["x-forwarded-host"] || req.headers.host || ""}`
      );
      const emailNotification = createdProduct ? await notifySubscribersOnProductPublish(createdProduct, appUrl) : null;
      res.status(201).json({ ...result, emailNotification });
    })
  );
  app2.put(
    "/api/admin/products/:id",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const id = Number(req.params.id);
      const b = req.body || {};
      const existing = await getProductById3(id, false);
      if (!existing) {
        res.status(404).json({ error: "Product not found." });
        return;
      }
      const name = typeof b.name === "string" ? b.name.trim() : existing.name;
      const categoryId = b.category_id !== void 0 ? b.category_id ? Number(b.category_id) : null : existing.category_id;
      const price = b.price !== void 0 ? Number(b.price) : existing.price;
      const compareAtPrice = b.compare_at_price !== void 0 ? b.compare_at_price === null || b.compare_at_price === "" ? null : Number(b.compare_at_price) : existing.compare_at_price;
      const description = typeof b.description === "string" ? b.description.trim() : existing.description;
      const details = Array.isArray(b.details) ? b.details.map((d) => String(d).trim()).filter(Boolean) : existing.details;
      const images = Array.isArray(b.images) ? b.images.map((img) => sanitizeLinkUrl(img, false)).filter(Boolean) : existing.images;
      const stock = b.stock !== void 0 ? Math.max(0, Math.floor(Number(b.stock) || 0)) : existing.stock;
      const productType = b.product_type === "external" ? "external" : "direct";
      const externalUrl = b.external_url !== void 0 ? sanitizeLinkUrl(b.external_url, false) : existing.external_url;
      const isFeatured = b.is_featured !== void 0 ? Boolean(b.is_featured) : existing.is_featured;
      const isActive = b.is_active !== void 0 ? Boolean(b.is_active) : existing.is_active;
      if (!name || !Number.isFinite(price) || price < 0) {
        res.status(400).json({ error: "Valid name and price are required." });
        return;
      }
      if (productType === "external" && !externalUrl) {
        res.status(400).json({ error: "External products require a valid http/https URL." });
        return;
      }
      const result = await updateProduct2(id, {
        name,
        category_id: categoryId,
        price,
        compare_at_price: compareAtPrice,
        description,
        details,
        images,
        stock,
        product_type: productType,
        external_url: externalUrl,
        is_featured: isFeatured,
        is_active: isActive
      });
      const updatedProduct = result.products.find((p) => p.id === id);
      const appUrl = resolveAppUrl(
        req.headers.origin || `${req.protocol}://${req.headers["x-forwarded-host"] || req.headers.host || ""}`
      );
      const emailNotification = updatedProduct ? await notifySubscribersOnProductPublish(updatedProduct, appUrl) : null;
      res.json({ ...result, emailNotification });
    })
  );
  app2.patch(
    "/api/admin/products/:id/stock",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const id = Number(req.params.id);
      const stock = Math.max(0, Math.floor(Number(req.body?.stock) || 0));
      const result = await updateProductStock2(id, stock);
      res.json(result);
    })
  );
  app2.delete(
    "/api/admin/products/:id",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const result = await deleteProduct2(Number(req.params.id));
      res.json(result);
    })
  );
  app2.get(
    "/api/admin/orders",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const search = typeof req.query.search === "string" ? req.query.search : "";
      const status = typeof req.query.status === "string" ? req.query.status : "";
      const orders = await listAllOrders3(search, status);
      res.json({ orders });
    })
  );
  app2.patch(
    "/api/admin/orders/:id/status",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const id = Number(req.params.id);
      const status = typeof req.body?.status === "string" ? req.body.status : null;
      const note = typeof req.body?.note === "string" ? req.body.note.trim() : "";
      if (!status || !ORDER_STATUSES.includes(status)) {
        res.status(400).json({ error: "Invalid order status." });
        return;
      }
      try {
        const result = await updateOrderStatus2(id, status, note);
        await handleOrderStatusSideEffects(result.order);
        res.json(result);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Unable to update order status.";
        const code = msg.toLowerCase().includes("not found") ? 404 : 400;
        res.status(code).json({ error: msg });
      }
    })
  );
  app2.get(
    "/api/admin/customers",
    requireAdmin2,
    asyncHandler2(async (_req, res) => {
      const customers = await listCustomers3();
      res.json({ customers });
    })
  );
  app2.get(
    "/api/admin/registered-customers",
    requireAdmin2,
    asyncHandler2(async (_req, res) => {
      const registry = await getAdminRegisteredCustomersAndSubscribers();
      res.json(registry);
    })
  );
  app2.get(
    "/api/admin/registered-customers/:id/orders",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Invalid customer ID." });
        return;
      }
      try {
        const result = await getAdminRegisteredCustomerOrders(id);
        res.json(result);
      } catch (err) {
        res.status(404).json({
          error: err instanceof Error ? err.message : "Customer not found."
        });
      }
    })
  );
  app2.get(
    "/api/search",
    asyncHandler2(async (req, res) => {
      const rawQ = typeof req.query.q === "string" ? req.query.q : "";
      const q = cleanSearchKeyword(rawQ);
      const rawCat = req.query.category ? Number(req.query.category) : null;
      const categoryId = rawCat !== null && Number.isInteger(rawCat) && rawCat > 0 ? rawCat : null;
      const sortRaw = typeof req.query.sort === "string" ? req.query.sort : "featured";
      const sortBy = sortRaw === "price-asc" || sortRaw === "price-desc" ? sortRaw : "featured";
      const limitRaw = req.query.limit ? Number(req.query.limit) : 40;
      const limit = Math.max(1, Math.min(100, Number.isFinite(limitRaw) ? limitRaw : 40));
      const [products, categories] = await Promise.all([
        listProducts3(true),
        listCategories3(true)
      ]);
      const { results, matchedCategory, topProduct } = searchProductsSmart(products, q, {
        categoryId,
        sortBy
      });
      const matchedCategories = matchCategoriesSmart(categories, q).slice(0, 6);
      res.json({
        query: q,
        total: results.length,
        status: results.length > 0 ? "Product Found" : "No Product Found",
        matched_category: matchedCategory,
        top_product: topProduct ? { id: topProduct.id, name: topProduct.name } : null,
        categories: matchedCategories,
        products: results.slice(0, limit)
      });
    })
  );
  app2.post(
    "/api/search/track",
    asyncHandler2(async (req, res) => {
      const body = req.body || {};
      const keyword = cleanSearchKeyword(typeof body.keyword === "string" ? body.keyword : "");
      const keywordNorm = normalizeSearchText(keyword);
      if (!keywordNorm || keywordNorm.length < 1) {
        res.json({ tracked: false });
        return;
      }
      const dedupeRaw = typeof body.client_key === "string" ? cleanSearchKeyword(body.client_key).slice(0, 32) : String(req.headers["user-agent"] || "").slice(0, 32);
      const dedupeKey = `${dedupeRaw}:${keywordNorm}`;
      if (shouldThrottleSearchTrack(dedupeKey)) {
        res.json({ tracked: false, throttled: true });
        return;
      }
      const [products, categories] = await Promise.all([
        listProducts3(true),
        listCategories3(true)
      ]);
      const { results, matchedCategory, topProduct } = searchProductsSmart(
        products,
        keyword
      );
      const matchedCats = matchCategoriesSmart(categories, keyword);
      const resolvedCategory = matchedCategory || (matchedCats[0]?.name ? matchedCats[0].name : "");
      try {
        await Promise.race([
          recordSearchAnalytics({
            keyword,
            resultCount: results.length,
            categoryName: resolvedCategory,
            topProductId: topProduct ? topProduct.id : null,
            topProductName: topProduct ? topProduct.name : ""
          }),
          new Promise((resolve) => setTimeout(resolve, 2500))
        ]);
      } catch {
      }
      res.status(202).json({
        tracked: true,
        result_count: results.length,
        status: results.length > 0 ? "Product Found" : "No Product Found"
      });
    })
  );
  app2.get(
    "/api/admin/search-analytics",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const from = typeof req.query.from === "string" ? req.query.from : void 0;
      const to = typeof req.query.to === "string" ? req.query.to : void 0;
      const q = typeof req.query.q === "string" ? req.query.q : void 0;
      const status = typeof req.query.status === "string" ? req.query.status : void 0;
      const analytics = await getAdminSearchAnalytics({
        from,
        to,
        q,
        status
      });
      res.json(analytics);
    })
  );
  app2.get(
    "/api/admin/search-analytics/export",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const from = typeof req.query.from === "string" ? req.query.from : void 0;
      const to = typeof req.query.to === "string" ? req.query.to : void 0;
      const q = typeof req.query.q === "string" ? req.query.q : void 0;
      const status = typeof req.query.status === "string" ? req.query.status : void 0;
      const analytics = await getAdminSearchAnalytics({
        from,
        to,
        q,
        status
      });
      const csv = `\uFEFF${buildSearchAnalyticsCsv(analytics)}`;
      const dateStamp = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="genie-bazar-search-analytics-${dateStamp}.csv"`
      );
      res.send(csv);
    })
  );
  app2.delete(
    "/api/admin/search-analytics/keyword/:id",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Invalid keyword ID." });
        return;
      }
      await deleteSearchKeywordById(id);
      res.json({ ok: true });
    })
  );
  app2.delete(
    "/api/admin/search-analytics/event/:id",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Invalid event ID." });
        return;
      }
      await deleteSearchEventById(id);
      res.json({ ok: true });
    })
  );
  app2.post(
    "/api/admin/search-analytics/clear",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const requested = req.body?.mode ?? req.body?.scope;
      const mode = requested === "no-result" ? "no-result" : "all";
      await clearAllSearchAnalytics(mode);
      res.json({ ok: true, mode });
    })
  );
  app2.post(
    "/api/customer/signup",
    asyncHandler2(async (req, res) => {
      const b = req.body || {};
      const appUrl = resolveAppUrl(
        req.headers.origin || `${req.protocol}://${req.headers["x-forwarded-host"] || req.headers.host || ""}`
      );
      try {
        const result = await registerPublicCustomer({
          fullName: typeof b.full_name === "string" ? b.full_name : "",
          email: typeof b.email === "string" ? b.email : "",
          password: typeof b.password === "string" ? b.password : "",
          confirmPassword: typeof b.confirm_password === "string" ? b.confirm_password : "",
          appUrl
        });
        setCustomerSessionCookie(req, res, result.customer);
        res.status(201).json({ ok: true, ...result });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Registration failed.";
        const statusCode = /already exists/i.test(msg) ? 409 : 400;
        res.status(statusCode).json({ error: msg });
      }
    })
  );
  app2.get("/api/customer/oauth/providers", (_req, res) => {
    res.json(getOAuthProviderStatus());
  });
  app2.get("/api/customer/oauth/:provider/url", (req, res) => {
    const rawProvider = String(req.params.provider || "").toLowerCase();
    if (rawProvider !== "google" && rawProvider !== "facebook") {
      res.status(404).json({ error: "Unsupported social login provider." });
      return;
    }
    const provider = rawProvider;
    const status = getOAuthProviderStatus();
    if (!status[provider].configured) {
      const secretNames = provider === "google" ? "GOOGLE_CLIENT_ID \u0993 GOOGLE_CLIENT_SECRET" : "FACEBOOK_CLIENT_ID \u0993 FACEBOOK_CLIENT_SECRET";
      res.status(503).json({
        error: `${provider === "google" ? "Google" : "Facebook"} OAuth \u098F\u0996\u09A8\u09CB \u09B8\u09C7\u099F\u0986\u09AA \u0995\u09B0\u09BE \u09B9\u09DF\u09A8\u09BF\u0964 Settings > Secrets-\u098F ${secretNames} \u09AF\u09CB\u0997 \u0995\u09B0\u09C1\u09A8\u0964`
      });
      return;
    }
    const { state, nonce } = createOAuthState(provider);
    setOAuthStateCookie(req, res, nonce, provider);
    const redirectUri = getOAuthRedirectUri(provider);
    if (provider === "google") {
      const params2 = new URLSearchParams({
        client_id: process.env["GOOGLE_CLIENT_ID"].trim(),
        redirect_uri: redirectUri,
        response_type: "code",
        scope: "openid email profile",
        state,
        prompt: "select_account"
      });
      res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params2.toString()}` });
      return;
    }
    const params = new URLSearchParams({
      client_id: process.env["FACEBOOK_CLIENT_ID"].trim(),
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "email,public_profile",
      state
    });
    res.json({ url: `https://www.facebook.com/v20.0/dialog/oauth?${params.toString()}` });
  });
  app2.get(
    ["/auth/google/callback", "/auth/google/callback/"],
    asyncHandler2(async (req, res) => {
      const code = typeof req.query.code === "string" ? req.query.code : "";
      const state = typeof req.query.state === "string" ? req.query.state : "";
      const oauthError = typeof req.query.error === "string" ? req.query.error : "";
      const stateNonce = parseCookieValue(req.headers.cookie, OAUTH_STATE_COOKIE_NAME);
      clearOAuthStateCookie(req, res, "google");
      if (oauthError) {
        res.status(400).type("html").send(renderOAuthCallbackHtml(false, "google", `Google sign in cancelled: ${oauthError}`));
        return;
      }
      if (!consumeOAuthState(state, stateNonce, "google")) {
        res.status(400).type("html").send(
          renderOAuthCallbackHtml(
            false,
            "google",
            "Security state validation failed or expired. Please try signing in again."
          )
        );
        return;
      }
      if (!code) {
        res.status(400).type("html").send(renderOAuthCallbackHtml(false, "google", "Missing Google authorization code."));
        return;
      }
      const clientId = process.env["GOOGLE_CLIENT_ID"]?.trim();
      const clientSecret = process.env["GOOGLE_CLIENT_SECRET"]?.trim();
      if (!clientId || !clientSecret) {
        res.status(500).type("html").send(renderOAuthCallbackHtml(false, "google", "Google OAuth credentials are not configured on the server."));
        return;
      }
      try {
        const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            code,
            client_id: clientId,
            client_secret: clientSecret,
            redirect_uri: getOAuthRedirectUri("google"),
            grant_type: "authorization_code"
          }).toString()
        });
        const tokenJson = await tokenRes.json();
        if (!tokenRes.ok || !tokenJson.access_token) {
          res.status(400).type("html").send(
            renderOAuthCallbackHtml(
              false,
              "google",
              tokenJson.error_description || tokenJson.error || "Failed to exchange Google authorization code."
            )
          );
          return;
        }
        const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
          headers: { Authorization: `Bearer ${tokenJson.access_token}` }
        });
        const profile = await profileRes.json();
        if (!profileRes.ok || !profile.email || profile.email_verified === false) {
          res.status(400).type("html").send(
            renderOAuthCallbackHtml(
              false,
              "google",
              "Google did not return a verified email address for this account."
            )
          );
          return;
        }
        const result = await loginOrCreateOAuthCustomer({
          provider: "google",
          providerUserId: String(profile.sub || profile.email),
          email: profile.email,
          fullName: String(profile.name || profile.email.split("@")[0]),
          emailVerified: true
        });
        setCustomerSessionCookie(req, res, result.customer);
        res.status(200).type("html").send(renderOAuthCallbackHtml(true, "google"));
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unexpected error during Google authentication.";
        const status = err?.status === 403 ? 403 : 500;
        res.status(status).type("html").send(renderOAuthCallbackHtml(false, "google", message));
      }
    })
  );
  app2.get(
    ["/auth/facebook/callback", "/auth/facebook/callback/"],
    asyncHandler2(async (req, res) => {
      const code = typeof req.query.code === "string" ? req.query.code : "";
      const state = typeof req.query.state === "string" ? req.query.state : "";
      const oauthError = typeof req.query.error === "string" ? req.query.error : "";
      const stateNonce = parseCookieValue(req.headers.cookie, OAUTH_STATE_COOKIE_NAME);
      clearOAuthStateCookie(req, res, "facebook");
      if (oauthError) {
        res.status(400).type("html").send(renderOAuthCallbackHtml(false, "facebook", `Facebook sign in cancelled: ${oauthError}`));
        return;
      }
      if (!consumeOAuthState(state, stateNonce, "facebook")) {
        res.status(400).type("html").send(
          renderOAuthCallbackHtml(
            false,
            "facebook",
            "Security state validation failed or expired. Please try signing in again."
          )
        );
        return;
      }
      if (!code) {
        res.status(400).type("html").send(renderOAuthCallbackHtml(false, "facebook", "Missing Facebook authorization code."));
        return;
      }
      const clientId = process.env["FACEBOOK_CLIENT_ID"]?.trim();
      const clientSecret = process.env["FACEBOOK_CLIENT_SECRET"]?.trim();
      if (!clientId || !clientSecret) {
        res.status(500).type("html").send(renderOAuthCallbackHtml(false, "facebook", "Facebook OAuth credentials are not configured on the server."));
        return;
      }
      try {
        const tokenParams = new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: getOAuthRedirectUri("facebook"),
          code
        });
        const tokenRes = await fetch(
          `https://graph.facebook.com/v20.0/oauth/access_token?${tokenParams.toString()}`
        );
        const tokenJson = await tokenRes.json();
        if (!tokenRes.ok || !tokenJson.access_token) {
          res.status(400).type("html").send(
            renderOAuthCallbackHtml(
              false,
              "facebook",
              tokenJson.error?.message || "Failed to exchange Facebook authorization code."
            )
          );
          return;
        }
        const profileParams = new URLSearchParams({
          fields: "id,name,email",
          access_token: tokenJson.access_token
        });
        const profileRes = await fetch(
          `https://graph.facebook.com/v20.0/me?${profileParams.toString()}`
        );
        const profile = await profileRes.json();
        if (!profileRes.ok || !profile.id) {
          res.status(400).type("html").send(
            renderOAuthCallbackHtml(
              false,
              "facebook",
              profile.error?.message || "Could not retrieve Facebook user profile."
            )
          );
          return;
        }
        if (!profile.email) {
          res.status(400).type("html").send(
            renderOAuthCallbackHtml(
              false,
              "facebook",
              "Facebook did not provide an email address. Please grant email permission or sign up with Email & Password."
            )
          );
          return;
        }
        const result = await loginOrCreateOAuthCustomer({
          provider: "facebook",
          providerUserId: String(profile.id),
          email: profile.email,
          fullName: String(profile.name || profile.email.split("@")[0]),
          emailVerified: true
        });
        setCustomerSessionCookie(req, res, result.customer);
        res.status(200).type("html").send(renderOAuthCallbackHtml(true, "facebook"));
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unexpected error during Facebook authentication.";
        const status = err?.status === 403 ? 403 : 500;
        res.status(status).type("html").send(renderOAuthCallbackHtml(false, "facebook", message));
      }
    })
  );
  app2.post(
    "/api/customer/resend-verification",
    asyncHandler2(async (req, res) => {
      const email = typeof req.body?.email === "string" ? req.body.email : "";
      const appUrl = resolveAppUrl(
        req.headers.origin || `${req.protocol}://${req.headers["x-forwarded-host"] || req.headers.host || ""}`
      );
      try {
        const result = await resendCustomerVerification(email, appUrl);
        res.json(result);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : "Could not resend verification email."
        });
      }
    })
  );
  app2.post(
    "/api/customer/verify-email",
    asyncHandler2(async (req, res) => {
      const b = req.body || {};
      try {
        const result = await verifyCustomerEmail({
          verifyToken: typeof b.verify_token === "string" ? b.verify_token : void 0,
          tokenHash: typeof b.token_hash === "string" ? b.token_hash : void 0,
          type: typeof b.type === "string" ? b.type : void 0,
          accessToken: typeof b.access_token === "string" ? b.access_token : void 0,
          code: typeof b.code === "string" ? b.code : void 0
        });
        setCustomerSessionCookie(req, res, result.customer);
        res.json({
          ok: true,
          customer: result.customer,
          subscriber: result.subscriber,
          message: "Email verified successfully! Your customer account is now active and you are subscribed to product & offer updates."
        });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : "Email verification failed."
        });
      }
    })
  );
  app2.post(
    "/api/customer/login",
    asyncHandler2(async (req, res) => {
      const email = typeof req.body?.email === "string" ? req.body.email : "";
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      try {
        const result = await loginCustomer({ email, password });
        setCustomerSessionCookie(req, res, result.customer);
        res.json({ ok: true, customer: result.customer, subscriber: result.subscriber });
      } catch (err) {
        const typed = err;
        const statusCode = typed.status || 401;
        res.status(statusCode).json({
          error: typed.message || "Sign in failed.",
          code: typed.code || ""
        });
      }
    })
  );
  app2.post(
    "/api/customer/forgot-password",
    asyncHandler2(async (req, res) => {
      const email = typeof req.body?.email === "string" ? req.body.email : "";
      const appUrl = resolveAppUrl(
        req.headers.origin || `${req.protocol}://${req.headers["x-forwarded-host"] || req.headers.host || ""}`
      );
      try {
        const result = await startCustomerPasswordReset(email, appUrl);
        res.json(result);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : "Unable to process password reset."
        });
      }
    })
  );
  app2.post(
    "/api/customer/reset-password",
    asyncHandler2(async (req, res) => {
      const b = req.body || {};
      try {
        await completeCustomerPasswordReset({
          resetToken: typeof b.reset_token === "string" ? b.reset_token : void 0,
          tokenHash: typeof b.token_hash === "string" ? b.token_hash : void 0,
          accessToken: typeof b.access_token === "string" ? b.access_token : void 0,
          newPassword: typeof b.new_password === "string" ? b.new_password : "",
          confirmPassword: typeof b.confirm_password === "string" ? b.confirm_password : ""
        });
        res.json({
          ok: true,
          message: "Password updated successfully! You can now sign in with your new password."
        });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : "Password reset failed."
        });
      }
    })
  );
  app2.post("/api/customer/logout", (req, res) => {
    if (!verifyCookieCsrf(req)) {
      res.status(403).json({ error: "Cross-site request validation failed." });
      return;
    }
    clearCustomerSessionCookie(req, res);
    res.json({ ok: true });
  });
  app2.get(
    "/api/customer/me",
    asyncHandler2(async (req, res) => {
      const state = await getAuthenticatedCustomerState(req);
      if (!state) {
        res.json({ authenticated: false, customer: null, subscriber: null });
        return;
      }
      res.json({
        authenticated: true,
        customer: state.customer,
        subscriber: state.subscriber
      });
    })
  );
  app2.patch(
    "/api/customer/profile",
    requireCustomer,
    asyncHandler2(async (req, res) => {
      const c = req.customer;
      const b = req.body || {};
      try {
        const result = await updateCustomerProfile(c.id, c.email.toLowerCase(), {
          full_name: typeof b.full_name === "string" ? b.full_name : c.full_name,
          phone: typeof b.phone === "string" ? b.phone : c.phone,
          delivery_address: typeof b.delivery_address === "string" ? b.delivery_address : c.delivery_address
        });
        res.json({ ok: true, customer: result.customer, subscriber: result.subscriber });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : "Unable to update profile."
        });
      }
    })
  );
  app2.get(
    "/api/customer/orders",
    requireCustomer,
    asyncHandler2(async (req, res) => {
      const orders = await listOrdersForCustomer(req.customer);
      res.json({ orders });
    })
  );
  app2.post(
    "/api/customer/newsletter",
    requireCustomer,
    asyncHandler2(async (req, res) => {
      const subscribe = Boolean(req.body?.subscribe);
      try {
        const subscriber = await updateOwnNewsletterStatus(
          req.customer,
          subscribe
        );
        res.json({ ok: true, subscriber });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : "Unable to update subscription."
        });
      }
    })
  );
  app2.post(
    "/api/newsletter/subscribe",
    asyncHandler2(async (req, res) => {
      const email = typeof req.body?.email === "string" ? req.body.email.trim() : "";
      try {
        const result = await subscribePublicNewsletterEmail(email);
        res.status(result.alreadySubscribed ? 200 : 201).json(result);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : "\u09B8\u09BE\u09AC\u09B8\u09CD\u0995\u09CD\u09B0\u09BE\u0987\u09AC \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u09B8\u09A0\u09BF\u0995 \u0987\u09AE\u09C7\u0987\u09B2 \u09A6\u09BF\u09A8\u0964"
        });
      }
    })
  );
  app2.get(
    "/api/newsletter/unsubscribe",
    asyncHandler2(async (req, res) => {
      const token = typeof req.query.token === "string" ? req.query.token : "";
      try {
        const result = await unsubscribeByToken(token);
        res.json(result);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : "Unsubscribe failed."
        });
      }
    })
  );
  app2.post(
    "/api/newsletter/unsubscribe",
    asyncHandler2(async (req, res) => {
      const token = typeof req.body?.token === "string" ? req.body.token : "";
      try {
        const result = await unsubscribeByToken(token);
        res.json(result);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : "Unsubscribe failed."
        });
      }
    })
  );
  app2.get(
    "/api/features/flags",
    asyncHandler2(async (_req, res) => {
      const flags = await getFeatureFlags();
      res.json({ flags });
    })
  );
  app2.get(
    "/api/features/quiz",
    asyncHandler2(async (_req, res) => {
      const quiz = await getDailyQuizPublic(false);
      res.json(quiz);
    })
  );
  app2.get(
    "/api/features/puzzle",
    asyncHandler2(async (_req, res) => {
      const puzzle = await getDailyPuzzlePublic();
      res.json(puzzle);
    })
  );
  app2.get(
    "/api/features/news",
    asyncHandler2(async (_req, res) => {
      const news = await getPublicDailyNews();
      res.json(news);
    })
  );
  app2.get(
    "/api/features/news/tts",
    asyncHandler2(async (req, res) => {
      const rawText = String(req.query.text || "").replace(/https?:\/\/\S+/gi, "").replace(/\s+/g, " ").trim();
      const rawLang = String(req.query.lang || "bn").toLowerCase();
      const lang = rawLang === "en" ? "en" : "bn";
      if (!rawText) {
        res.status(400).json({ error: "Text is required." });
        return;
      }
      const text = rawText.slice(0, 200);
      const encoded = encodeURIComponent(text);
      const upstreamUrls = [
        `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${lang}&q=${encoded}`,
        `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${lang}&q=${encoded}`
      ];
      for (const upstreamUrl of upstreamUrls) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 6e3);
        try {
          const upstream = await fetch(upstreamUrl, {
            signal: controller.signal,
            headers: {
              "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
              Referer: "https://translate.google.com/",
              Accept: "audio/mpeg,audio/*;q=0.9,*/*;q=0.8"
            }
          });
          if (!upstream.ok) continue;
          const ct = (upstream.headers.get("content-type") || "").toLowerCase();
          if (!ct.includes("audio") && !ct.includes("mpeg") && !ct.includes("octet-stream")) {
            continue;
          }
          const arrayBuf = await upstream.arrayBuffer();
          if (arrayBuf.byteLength < 256) continue;
          res.setHeader("Content-Type", "audio/mpeg");
          res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=604800");
          res.status(200).send(Buffer.from(arrayBuf));
          return;
        } catch {
        } finally {
          clearTimeout(timer);
        }
      }
      res.status(502).json({ error: "Voice audio service temporarily unavailable." });
    })
  );
  app2.get(
    "/api/features/news/:id",
    asyncHandler2(async (req, res) => {
      const articleId = String(req.params.id || "").trim();
      const article = await getPublishedNewsArticleById(articleId);
      if (!article) {
        res.status(404).json({ error: "News article not found or expired." });
        return;
      }
      res.json({ article });
    })
  );
  app2.get(
    "/api/features/weather",
    asyncHandler2(async (req, res) => {
      const flags = await getFeatureFlags();
      if (!flags.weather_update_enabled) {
        res.status(403).json({ error: "Weather Update is currently disabled by Admin." });
        return;
      }
      const lat = Number(req.query.lat);
      const lng = Number(req.query.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        res.status(400).json({ error: "Valid latitude and longitude coordinates are required." });
        return;
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7e3);
      try {
        const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
          lat.toFixed(4)
        )}&longitude=${encodeURIComponent(
          lng.toFixed(4)
        )}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,wind_speed_10m&hourly=temperature_2m,precipitation_probability,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=5&timezone=auto`;
        const weatherRes = await fetch(forecastUrl, { signal: controller.signal });
        if (!weatherRes.ok) {
          res.status(502).json({
            error: `Weather service returned HTTP ${weatherRes.status}. Please retry shortly.`
          });
          return;
        }
        const weatherData = await weatherRes.json();
        res.json({ weather: weatherData, fetchedAt: (/* @__PURE__ */ new Date()).toISOString() });
      } catch {
        res.status(502).json({
          error: "Unable to reach the live Weather API (Open-Meteo). Check network connectivity."
        });
      } finally {
        clearTimeout(timer);
      }
    })
  );
  app2.get(
    "/api/features/weather/search",
    asyncHandler2(async (req, res) => {
      const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
      if (q.length < 2) {
        res.json({ results: [] });
        return;
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6e3);
      try {
        const geoRes = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
            q
          )}&count=6&language=en&format=json`,
          { signal: controller.signal }
        );
        if (!geoRes.ok) {
          res.status(502).json({ error: "City search API unavailable right now." });
          return;
        }
        const data = await geoRes.json();
        res.json({ results: Array.isArray(data.results) ? data.results : [] });
      } catch {
        res.status(502).json({ error: "Unable to reach city search API." });
      } finally {
        clearTimeout(timer);
      }
    })
  );
  app2.get(
    "/api/admin/features",
    requireAdmin2,
    asyncHandler2(async (_req, res) => {
      const payload = await getAdminCommunityOverview();
      res.json(payload);
    })
  );
  app2.put(
    "/api/admin/features/flags",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const flags = await updateFeatureFlags(req.body || {});
      res.json({ flags });
    })
  );
  app2.post(
    "/api/admin/features/quiz/refresh",
    requireAdmin2,
    asyncHandler2(async (_req, res) => {
      const quiz = await getDailyQuizPublic(true);
      res.json({ quiz });
    })
  );
  app2.post(
    "/api/admin/features/quiz/question",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const b = req.body || {};
      const question = typeof b.question === "string" ? b.question.trim() : "";
      const options = Array.isArray(b.options) ? b.options.map((o) => String(o).trim()).filter(Boolean) : [];
      const correctIndex = Number(b.correctIndex) || 0;
      const category = b.category === "Islamic" ? "Islamic" : "General Knowledge";
      const explanation = typeof b.explanation === "string" ? b.explanation.trim() : "";
      if (!question || options.length < 2) {
        res.status(400).json({ error: "Question and at least 2 options are required." });
        return;
      }
      const quiz = await addCustomQuizQuestion({
        category,
        question,
        options,
        correctIndex: Math.min(options.length - 1, Math.max(0, correctIndex)),
        explanation: explanation || `Correct Answer: ${options[correctIndex] || options[0]}`
      });
      res.json({ quiz });
    })
  );
  app2.post(
    "/api/admin/features/quiz/cleanup",
    requireAdmin2,
    asyncHandler2(async (_req, res) => {
      const quiz = await cleanupOldQuizzes();
      res.json({ quiz });
    })
  );
  app2.post(
    "/api/admin/features/puzzle/cleanup",
    requireAdmin2,
    asyncHandler2(async (_req, res) => {
      const puzzle = await cleanupOldPuzzles();
      res.json({ puzzle });
    })
  );
  app2.put(
    "/api/admin/features/news/config",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const config = await updateNewsConfig(req.body || {});
      res.json({ config });
    })
  );
  app2.post(
    "/api/admin/features/news/sources",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const b = req.body || {};
      const url = typeof b.url === "string" ? b.url.trim() : "";
      const name = typeof b.name === "string" ? b.name.trim() : "";
      const trusted = b.trusted !== false;
      try {
        await addNewsSource(name, url, trusted);
        const collected = await collectApprovedNews(true);
        const overview = await getAdminCommunityOverview();
        res.json({
          overview,
          collectedCount: collected.collected,
          publishedCount: collected.published,
          pendingCount: collected.pending
        });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : "Unable to add news source."
        });
      }
    })
  );
  app2.patch(
    "/api/admin/features/news/sources/:id",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      await toggleNewsSource(String(req.params.id), req.body || {});
      const overview = await getAdminCommunityOverview();
      res.json({ overview });
    })
  );
  app2.delete(
    "/api/admin/features/news/sources/:id",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      await deleteNewsSource(String(req.params.id));
      const overview = await getAdminCommunityOverview();
      res.json({ overview });
    })
  );
  app2.post(
    "/api/admin/features/news/collect",
    requireAdmin2,
    asyncHandler2(async (_req, res) => {
      const result = await collectApprovedNews(true);
      const overview = await getAdminCommunityOverview();
      res.json({
        overview,
        collectedCount: result.collected,
        publishedCount: result.published,
        pendingCount: result.pending
      });
    })
  );
  app2.post(
    "/api/admin/features/news/articles",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const b = req.body || {};
      try {
        const article = await createManualNewsArticle({
          title: String(b.title || ""),
          summary: String(b.summary || ""),
          body: typeof b.body === "string" ? b.body : void 0,
          image_url: typeof b.image_url === "string" ? b.image_url : null,
          source_credit: typeof b.source_credit === "string" ? b.source_credit : null,
          source_url: typeof b.source_url === "string" ? b.source_url : null
        });
        const overview = await getAdminCommunityOverview();
        res.status(201).json({ article, overview });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : "Unable to publish news article."
        });
      }
    })
  );
  app2.patch(
    "/api/admin/features/news/articles/:id",
    requireAdmin2,
    asyncHandler2(async (req, res) => {
      const action = req.body?.action;
      if (action !== "publish" && action !== "archive" && action !== "delete") {
        res.status(400).json({ error: "Invalid article action." });
        return;
      }
      await updateNewsArticleStatus(String(req.params.id), action);
      const overview = await getAdminCommunityOverview();
      res.json({ overview });
    })
  );
  const handleProductSharePage = async (req, res) => {
    const pathMatch = /^\/p\/(\d+)\/?$/i.exec(req.path || "");
    const rawId = Number(req.params.id ?? pathMatch?.[1] ?? req.query.product);
    const baseHtml = readBuiltIndexHtml();
    const hostHeader = String(req.headers["x-forwarded-host"] || req.headers.host || "");
    const protoHeader = String(req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim();
    const origin = resolvePublicOrigin(protoHeader, hostHeader);
    if (!Number.isInteger(rawId) || rawId <= 0) {
      if (baseHtml) {
        res.status(200).type("html").send(baseHtml);
      } else {
        res.redirect(302, `${origin}/`);
      }
      return;
    }
    try {
      await syncBeforeRead();
      const [product, settings] = await Promise.all([
        getProductById3(rawId, true),
        getPublicSettings3()
      ]);
      if (!product) {
        if (baseHtml) {
          res.status(200).type("html").send(baseHtml);
        } else {
          res.redirect(302, `${origin}/`);
        }
        return;
      }
      const og = buildProductOgMeta(product, settings, origin);
      res.setHeader("Cache-Control", "public, max-age=120, s-maxage=300");
      if (baseHtml) {
        res.status(200).type("html").send(injectOgMetaIntoHtml(baseHtml, og));
      } else {
        const safeFallbackUrl = `${origin}/?product=${product.id}&og_skip=1`;
        res.status(200).type("html").send(renderFallbackProductHtml(og, safeFallbackUrl));
      }
    } catch {
      if (baseHtml) {
        res.status(200).type("html").send(baseHtml);
      } else {
        res.redirect(302, `${origin}/?product=${rawId}&og_skip=1`);
      }
    }
  };
  const handleNewsSharePage = async (req, res) => {
    const pathMatch = /^\/news\/([a-zA-Z0-9_-]+)\/?$/i.exec(req.path || "");
    const rawId = String(req.params.id ?? pathMatch?.[1] ?? req.query.article ?? "").trim();
    const baseHtml = readBuiltIndexHtml();
    const hostHeader = String(req.headers["x-forwarded-host"] || req.headers.host || "");
    const protoHeader = String(req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim();
    const origin = resolvePublicOrigin(protoHeader, hostHeader);
    if (!rawId || !/^[a-zA-Z0-9_-]{3,100}$/.test(rawId)) {
      if (baseHtml) {
        res.status(200).type("html").send(baseHtml);
      } else {
        res.redirect(302, `${origin}/?view=news`);
      }
      return;
    }
    try {
      await syncBeforeRead();
      const [article, settings] = await Promise.all([
        getPublishedNewsArticleById(rawId),
        getPublicSettings3()
      ]);
      if (!article) {
        if (baseHtml) {
          res.status(200).type("html").send(baseHtml);
        } else {
          res.redirect(302, `${origin}/?view=news`);
        }
        return;
      }
      const og = buildNewsOgMeta(article, settings.site_name, origin);
      res.setHeader("Cache-Control", "public, max-age=120, s-maxage=300");
      if (baseHtml) {
        res.status(200).type("html").send(injectOgMetaIntoHtml(baseHtml, og));
      } else {
        const safeFallbackUrl = `${origin}/?view=news&article=${encodeURIComponent(article.id)}&og_skip=1`;
        res.status(200).type("html").send(renderFallbackProductHtml(og, safeFallbackUrl));
      }
    } catch {
      if (baseHtml) {
        res.status(200).type("html").send(baseHtml);
      } else {
        res.redirect(302, `${origin}/?view=news&article=${encodeURIComponent(rawId)}&og_skip=1`);
      }
    }
  };
  app2.get("/p/:id", asyncHandler2(async (req, res) => {
    await handleProductSharePage(req, res);
  }));
  app2.get("/news/:id", asyncHandler2(async (req, res) => {
    await handleNewsSharePage(req, res);
  }));
  app2.get("/", (req, res, next) => {
    const productQuery = Number(req.query.product);
    if (Number.isInteger(productQuery) && productQuery > 0 && !req.query.og_skip) {
      handleProductSharePage(req, res).catch(next);
      return;
    }
    const viewQuery = String(req.query.view || "").trim().toLowerCase();
    const articleQuery = String(req.query.article || "").trim();
    if (viewQuery === "news" && articleQuery && !req.query.og_skip) {
      handleNewsSharePage(req, res).catch(next);
      return;
    }
    next();
  });
  app2.get("/api/share-product", asyncHandler2(async (req, res) => {
    await handleProductSharePage(req, res);
  }));
  app2.get("/api/share-product/:id", asyncHandler2(async (req, res) => {
    await handleProductSharePage(req, res);
  }));
  app2.get("/api/share-news", asyncHandler2(async (req, res) => {
    await handleNewsSharePage(req, res);
  }));
  app2.get("/api/share-news/:id", asyncHandler2(async (req, res) => {
    await handleNewsSharePage(req, res);
  }));
  registerPlatformUpgradeRoutes(app2);
  app2.use((err, req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (req.path.startsWith("/api")) {
      console.error(`[API Error] ${req.method} ${req.path}:`, err);
      const message = err instanceof Error && err.message ? err.message : "An unexpected server error occurred.";
      res.status(500).json({ error: message });
      return;
    }
    next(err);
  });
  return app2;
}

// server/vercel-entry.ts
var app = createApp();
var vercel_entry_default = app;
export {
  vercel_entry_default as default
};
