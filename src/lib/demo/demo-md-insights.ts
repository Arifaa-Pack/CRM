/** Sample answer for the MD view's sales insights (18 Dec), until the backend has an endpoint for them. */
import type { MdInsights } from "@/lib/api/admin";

const WON_DEALS: MdInsights["won_deals"] = [
  { number: "D-1009", buyer: "Royal Feast Banquets", product: "660ml Foil Container", quantity: 35000, unit: "pcs", unit_price_aed: 0.31, total_aed: 10850, won_at: "2026-11-28T11:20:00+04:00" },
  { number: "D-0987", buyer: "Spice Route Catering", product: "450ml Foil Container", quantity: 60000, unit: "pcs", unit_price_aed: 0.27, total_aed: 16200, won_at: "2026-11-21T15:05:00+04:00" },
  { number: "D-0972", buyer: "Kovai Cloud Kitchens", product: "1000ml Round Container", quantity: 25000, unit: "pcs", unit_price_aed: 0.42, total_aed: 10500, won_at: "2026-11-14T10:40:00+04:00" },
  { number: "D-0961", buyer: "Tiffin Express", product: "250ml Sauce Cup", quantity: 100000, unit: "pcs", unit_price_aed: 0.09, total_aed: 9000, won_at: "2026-11-02T16:10:00+04:00" },
  { number: "D-0948", buyer: "Green Leaf Restaurants", product: "660ml Foil Container", quantity: 15000, unit: "pcs", unit_price_aed: 0.32, total_aed: 4800, won_at: "2026-10-24T11:55:00+04:00" },
];

export function sampleMdInsights(): MdInsights {
  return {
    website: { visitors: 1240, became_buyers: 38 },
    won_deals: WON_DEALS,
    best_sellers: [
      { product: "660ml Foil Container", quantity: 50000, deals: 2 },
      { product: "250ml Sauce Cup", quantity: 100000, deals: 1 },
      { product: "450ml Foil Container", quantity: 60000, deals: 1 },
      { product: "1000ml Round Container", quantity: 25000, deals: 1 },
    ],
    sales_by_hour: { "10": 2, "11": 4, "12": 1, "15": 3, "16": 2 },
    sales_by_month: { "2026-09": 3, "2026-10": 5, "2026-11": 8, "2026-12": 2 },
    sales_by_date: { "2026-11-28": 2, "2026-11-21": 2, "2026-11-14": 1, "2026-11-02": 1, "2026-10-24": 1 },
  };
}
