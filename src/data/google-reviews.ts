// Avaliações das LOJAS no Google (atendimento), não de um modelo de moto.
// Copiadas do Google Maps como estão escritas; nota e total são os da ficha, com as avaliações de 1 estrela.
export type GoogleStoreReviews = {
  store: string;
  rating: number;
  total: number;
  url: string;
  comments: { author: string; stars: number; text: string }[];
};

export const googleReviewsCheckedAt = "dez/2026";

export const googleReviews: GoogleStoreReviews[] = [
  {
    store: "LL Motos Anápolis",
    rating: 4.8,
    total: 16,
    url: "https://www.google.com/maps?cid=5621362385858044437",
    comments: [
      { author: "Thunder 18", stars: 5, text: "Foi ótimo o atendimento do Emerson!" },
      { author: "Polyana P.", stars: 5, text: "Passo em frente todos os dias ..mais hoje me emprecionei com algo que eu vi....7.49 da manhã alguém abrindo a loja e agradecendo a Deus orando com a mão estendida,isso e lindo e raro de se ver estão de parabéns,a gratidão e algo maravilhoso... continuem assim ,.." },
    ],
  },
  {
    store: "Shineray Goianésia",
    rating: 4.2,
    total: 15,
    url: "https://www.google.com/maps?cid=14752253958673842004",
    comments: [
      { author: "Claudio N.", stars: 5, text: "ótima experiência! o vendedor paulo é muito bom! gente boa demais!!" },
      { author: "Marcello G.", stars: 5, text: "Ótima loja atendimento diferenciado assistência excelente" },
      { author: "Max", stars: 5, text: "Melhor concessionária de moto em Goianésia, completa com oficina e bom atendimento!" },
    ],
  },
];
