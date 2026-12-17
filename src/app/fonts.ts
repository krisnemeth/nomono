import { Atkinson_Hyperlegible_Mono, Atkinson_Hyperlegible_Next } from "next/font/google";

// Text: drawn by the Braille Institute so that no two letters look alike. latin-ext carries ő and ű.
const text = Atkinson_Hyperlegible_Next({ subsets: ["latin", "latin-ext"], variable: "--font-text" });
// Times: every digit is as wide as the next, so a running clock doesn't shiver.
const digits = Atkinson_Hyperlegible_Mono({ subsets: ["latin"], variable: "--font-digits", weight: "variable" });

export const fontVariables = [text, digits].map((f) => f.variable).join(" ");
