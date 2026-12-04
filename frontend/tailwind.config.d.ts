// Types for importing tailwind.config.js from TypeScript (used by the explainer video
// so it reads the brand colours from the one place they are defined).
type Scale = Record<'50' | '100' | '200' | '300' | '400' | '500' | '600' | '700', string>;

declare const config: {
  theme: {
    extend: {
      fontFamily: { sans: string[] };
      colors: { brand: Scale & Record<'800' | '900' | '950', string>; accent: Scale };
      boxShadow: { card: string; lift: string };
    };
  };
};
export default config;
