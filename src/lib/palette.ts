export interface CoverPalette {
  from: string;
  to: string;
  accent: string;
  soft: string;
}

export const COVER_PALETTES: Record<string, CoverPalette> = {
  chinese: { from: '#3A1C1C', to: '#C8553D', accent: '#F6C28B', soft: '#FBEADB' },
  math: { from: '#0D2B33', to: '#1D5C63', accent: '#F2C14E', soft: '#E7F2EF' },
  english: { from: '#101F36', to: '#3D5A80', accent: '#F4A261', soft: '#E8EEF6' },
  science: { from: '#0D2E2B', to: '#2A9D8F', accent: '#FFD166', soft: '#E2F3EF' },
  physics: { from: '#10243D', to: '#3A6EA5', accent: '#F7B267', soft: '#E6EEF8' },
  chemistry: { from: '#211A38', to: '#7B5EA7', accent: '#F4D35E', soft: '#EEE9F7' },
  biology: { from: '#172B14', to: '#4F772D', accent: '#D4E09B', soft: '#EAF1E2' },
  economics: { from: '#33200D', to: '#B5651D', accent: '#F2C078', soft: '#F8EDE0' },
  programming: { from: '#0E1B24', to: '#2A6F77', accent: '#F4A261', soft: '#E4F0F0' },
  data: { from: '#0B2B2A', to: '#0F766E', accent: '#F6BD60', soft: '#E2F2F0' },
  ai: { from: '#1B1633', to: '#5B4B8A', accent: '#F28482', soft: '#ECE9F5' },
  office: { from: '#2E1D0C', to: '#BC6C25', accent: '#FFE8A3', soft: '#F9EEDD' },
};

export function paletteFor(subjectId: string): CoverPalette {
  return COVER_PALETTES[subjectId] ?? { from: '#10202E', to: '#1D5C63', accent: '#F2C14E', soft: '#E7F2EF' };
}
