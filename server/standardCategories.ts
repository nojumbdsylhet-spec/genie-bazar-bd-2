export interface StandardCategorySeed {
  name: string;
  slug: string;
  description: string;
}

/**
 * Standard e-commerce catalog categories added idempotently without modifying
 * or removing any existing merchant categories. Storefront hides categories
 * that have zero active products; Admin Panel always shows all of them.
 */
export const STANDARD_ECOMMERCE_CATEGORIES: StandardCategorySeed[] = [
  { name: 'Electronics & Gadgets', slug: 'electronics-gadgets', description: 'Smart devices, everyday electronics, and tech essentials.' },
  { name: 'Smartphones & Tablets', slug: 'smartphones-tablets', description: 'Mobile phones, tablets, and feature phones.' },
  { name: 'Mobile Accessories', slug: 'mobile-accessories', description: 'Chargers, cables, power banks, cases, and screen protectors.' },
  { name: 'Computers & Laptops', slug: 'computers-laptops', description: 'Laptops, desktops, monitors, keyboards, and storage.' },
  { name: 'Audio & Headphones', slug: 'audio-headphones', description: 'Earbuds, wireless headphones, speakers, and microphones.' },
  { name: 'Watches & Wearables', slug: 'watches-wearables', description: 'Smartwatches, fitness bands, and classic wristwatches.' },
  { name: 'Cameras & Photography', slug: 'cameras-photography', description: 'DSLR cameras, tripods, gimbals, and studio lighting.' },
  { name: 'Gaming & Consoles', slug: 'gaming-consoles', description: 'Controllers, headsets, gaming chairs, and accessories.' },
  { name: "Men's Fashion", slug: 'mens-fashion', description: 'Shirts, t-shirts, jeans, trousers, and men’s apparel.' },
  { name: "Women's Fashion", slug: 'womens-fashion', description: 'Sarees, kurtis, dresses, tops, and everyday wear.' },
  { name: 'Traditional & Ethnic Wear', slug: 'traditional-ethnic-wear', description: 'Panjabi, fatua, salwar kameez, and festive collections.' },
  { name: 'Shoes & Footwear', slug: 'shoes-footwear', description: 'Sneakers, formal shoes, sandals, and casual footwear.' },
  { name: 'Bags & Luggage', slug: 'bags-luggage', description: 'Backpacks, handbags, wallets, and travel luggage.' },
  { name: 'Jewellery & Accessories', slug: 'jewellery-accessories', description: 'Necklaces, earrings, bracelets, belts, and sunglasses.' },
  { name: 'Health & Beauty', slug: 'health-beauty', description: 'Personal care, wellness devices, and beauty essentials.' },
  { name: 'Skincare & Haircare', slug: 'skincare-haircare', description: 'Cleansers, serums, shampoos, oils, and daily care.' },
  { name: 'Perfumes & Fragrances', slug: 'perfumes-fragrances', description: 'Perfumes, body sprays, attar, and gift sets.' },
  { name: 'Groceries & Daily Essentials', slug: 'groceries-essentials', description: 'Pantry staples, oil, rice, spices, and household goods.' },
  { name: 'Food & Beverages', slug: 'food-beverages', description: 'Snacks, tea, coffee, honey, organic foods, and drinks.' },
  { name: 'Home & Kitchen', slug: 'home-kitchen', description: 'Cookware, dining, organizers, bedding, and kitchen tools.' },
  { name: 'Home Appliances', slug: 'home-appliances', description: 'Blenders, kettles, irons, fans, rice cookers, and more.' },
  { name: 'Furniture & Decor', slug: 'furniture-decor', description: 'Racks, lamps, wall art, curtains, and living space decor.' },
  { name: 'Baby, Kids & Maternity', slug: 'baby-kids-maternity', description: 'Baby care, diapers, kids clothing, and maternity items.' },
  { name: 'Toys & Hobbies', slug: 'toys-hobbies', description: 'Educational toys, puzzles, RC toys, and collectibles.' },
  { name: 'Sports & Fitness', slug: 'sports-fitness', description: 'Gym gear, yoga mats, sportswear, and outdoor games.' },
  { name: 'Books & Stationery', slug: 'books-stationery', description: 'Books, notebooks, pens, art supplies, and office tools.' },
  { name: 'Automotive & Motorbike', slug: 'automotive-motorbike', description: 'Helmets, car care, tools, and riding accessories.' },
  { name: 'Tools & Hardware', slug: 'tools-hardware', description: 'Hand tools, power tools, electricals, and home repair.' },
  { name: 'Pet Supplies', slug: 'pet-supplies', description: 'Pet food, grooming, bowls, litter, and accessories.' },
  { name: 'Islamic & Lifestyle', slug: 'islamic-lifestyle', description: 'Prayer mats, tasbih, caps, Islamic books, and attar.' },
  { name: 'Gifts & Occasions', slug: 'gifts-occasions', description: 'Gift boxes, flowers, Eid/wedding gifts, and party items.' },
  { name: 'Garden & Outdoor', slug: 'garden-outdoor', description: 'Planters, seeds, gardening tools, and patio items.' },
];

export const STANDARD_CATEGORIES_SEED_KEY = '_standard_categories_seeded_v1';
