

export type Point = [number, number];
export type Matrix = [number, number, number, number];
export type Box = { left: number; top: number; right: number; bottom: number };
export type Specificity = [number, number, number];
export type CascadePriority = [number, number, number, number, number];
export type Rule = { selector: string; values: Map<string, Declaration>; specificity: Specificity };
export type Declaration = { value: string; important: boolean };
export type ClassContract = { name: string; members: string[]; methods: string[] };
export type ClassReferenceLanguage = "en" | "ja";
export type ClassReferenceIntegrity = {
  accepted: boolean;
  reasons: string[];
  nodes: { name: string; box: Box; anchors: Point[] }[];
  edges: number;
  scope: "class-inheritance-text-anchors";
};

export const CONTRACTS: Record<ClassReferenceLanguage, ClassContract[]> = {
  en: [
    {
      name: "Animal",
      members: ["+int age", "+String gender"],
      methods: ["+isMammal()", "+mate()"],
    },
    { name: "Duck", members: ["+String beakColor"], methods: ["+swim()", "+quack()"] },
    { name: "Fish", members: ["-int sizeInFeet"], methods: ["-canEat()"] },
    { name: "Zebra", members: ["+bool is_wild"], methods: ["+run()"] },
  ],
  ja: [
    { name: "動物", members: ["+int 年齢", "+String 性別"], methods: ["+哺乳類か()", "+交配()"] },
    { name: "アヒル", members: ["+String くちばしの色"], methods: ["+泳ぐ()", "+鳴く()"] },
    { name: "魚", members: ["-int 体長フィート"], methods: ["-食べられるか()"] },
    { name: "シマウマ", members: ["+bool 野生か"], methods: ["+走る()"] },
  ],
};
