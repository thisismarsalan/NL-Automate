import type { Product } from "./types";

/**
 * Demo catalogue so the studio can be tried before a real Excel file exists.
 * Names and prices mirror the designer's own "She Said Yes!" newsletter.
 */
export const SAMPLE_PRODUCTS: Product[] = [
  {
    id: "sample-1",
    name: "The Wedding Vows Basket",
    price: "68",
    imageUrl:
      "https://placehold.co/800x729/F3E3D3/8E1F2B/png?text=Vows+Basket",
    link: "",
    inBody: true,
    inHero: true,
  },
  {
    id: "sample-2",
    name: "TCS Love Box - Premium",
    price: "68",
    imageUrl:
      "https://placehold.co/800x729/EADFD0/8E1F2B/png?text=Love+Box",
    link: "",
    inBody: true,
    inHero: true,
  },
  {
    id: "sample-3",
    name: "Pink Truffle Box 200G",
    price: "45",
    imageUrl:
      "https://placehold.co/800x729/F0E0D2/8E1F2B/png?text=Truffle+Box",
    link: "",
    inBody: true,
    inHero: true,
  },
  {
    id: "sample-4",
    name: "Royal Rose Hatbox - Red Roses",
    price: "54",
    imageUrl:
      "https://placehold.co/800x729/E6D6C8/8E1F2B/png?text=Roses+Hatbox",
    link: "",
    inBody: true,
    inHero: false,
  },
];
