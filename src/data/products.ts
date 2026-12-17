import { depotSlugs } from "@/config/store";
// Conteúdo das motos. Preço, estoque e link do cartão vêm do banco (painel /admin → Produtos).
// Ficha técnica: SOMENTE dados confirmados pela loja. Para acrescentar, edite `specs`.

export type Product = {
  slug: string;
  /** Nome curto (resumo, carrinho, WhatsApp). */
  name: string;
  /** Título do anúncio, no padrão Mercado Livre. */
  title: string;
  category: string;
  /** Preço à vista em centavos (padrão; o banco manda o valor real). */
  price: number;
  color: string;
  condition: "Novo";
  highlights: string[];
  /** Destaques curtos mostrados sobre a foto (ícone + texto). */
  badges: { icon: "zap" | "battery" | "basket" | "seat" | "leaf" | "retro" | "box" | "light" | "disc"; label: string }[];
  specs: { label: string; value: string }[];
  stock: number;
  badge: string;
  images: { white: string; studio: string; street: string };
  video?: { src: string; poster: string };
  /** Cores à venda. A primeira é a padrão. `photos` ausente = usa as fotos padrão do produto (images + vídeo). */
  colors?: ProductColor[];
  /** Opiniões do MESMO modelo no Mercado Livre (página de catálogo, compradores de várias lojas). */
  reviews?: MarketplaceReviews;
  /** Mostra na página as avaliações das lojas no Google (src/data/google-reviews.ts). */
  storeReviews?: boolean;
  /** Galpões (slugs de `depots`) que têm o modelo. Ausente = os três. Define de onde sai o frete e onde se retira. */
  depots?: string[];
  /** Aviso sob as cores (ex.: foto só de uma cor). */
  colorNote?: string;
};

export type ProductColor = { name: string; hex: string; photos?: string[] };

const photos = (slug: string, color: string, n: number) => Array.from({ length: n }, (_, i) => `/img/cores/${slug}/${color}/${String(i + 1).padStart(2, "0")}.jpg`);

export type MarketplaceReviews = {
  source: "Mercado Livre";
  /** Página do modelo no Mercado Livre, para o cliente conferir. */
  url: string;
  rating: number;
  total: number;
  /** Quando a nota foi copiada (mês/ano). */
  checkedAt: string;
  /**
   * Comentários copiados sem edição. Ficam de fora os que falam da loja que vendeu
   * (atendimento, entrega, embalagem), elogio ou reclamação, porque não são da Lima.
   */
  /**
   * TODAS as opiniões com comentário ou foto, na ordem do ML, cada uma com as SUAS fotos
   * (copiadas para /img/avaliacoes; ficam de fora fotos com rosto, placa ou outro dado pessoal).
   * Ficam de fora só as que falam da loja que vendeu (atendimento, entrega), contadas em `aboutSeller`.
   */
  comments: { stars: number; text: string; when: string; photos?: string[] }[];
  /** Quantas avaliações há com 5, 4, 3, 2 e 1 estrela (soma = total). */
  histogram: [number, number, number, number, number];
  /** Opiniões que falam só da loja que vendeu e por isso não aparecem. */
  aboutSeller: number;
};

const av = (slug: string, ...n: string[]) => n.map((x) => `/img/avaliacoes/${slug}/${x}.jpg`);

const img = (slug: string) => ({ white: `/img/${slug}-branco.jpg`, studio: `/img/${slug}-estudio.jpg`, street: `/img/${slug}-rua.jpg` });
const vid = (slug: string) => ({ src: `/videos/${slug}.mp4`, poster: `/videos/${slug}-poster.jpg` });

export const products: Product[] = [
  {
    slug: "scooter-500w",
    name: "Scooter Elétrica 500 W",
    title: "Scooter Elétrica 500W Preta com Cesta Dianteira e Encosto",
    category: "Scooters elétricas",
    price: 399000,
    color: "Preta",
    condition: "Novo",
    highlights: ["Motor de 500 W de potência", "Cesta dianteira", "Banco com encosto", "Zero gasolina: você só carrega a bateria"],
    badges: [{ icon: "zap", label: "500 W" }, { icon: "basket", label: "Cesta" }, { icon: "seat", label: "Encosto" }, { icon: "leaf", label: "Zero gasolina" }],
    specs: [
      { label: "Potência", value: "500 W" },
      { label: "Cesta dianteira", value: "Sim" },
      { label: "Encosto/banco com apoio", value: "Sim" },
    ],
    stock: 10,
    badge: "Oferta de inauguração",
    images: img("scooter-500w"),
    video: vid("scooter-500w"),
  },
  {
    slug: "cappuccino",
    name: "Cappuccino",
    storeReviews: true,
    title: "Scooter Elétrica Cappuccino Retrô Até 70 km com Baú",
    category: "Scooters elétricas",
    price: 799000,
    color: "Verde-menta",
    condition: "Novo",
    highlights: ["Visual retrô", "Até 70 km de autonomia", "Baú traseiro", "Banco bege"],
    badges: [{ icon: "battery", label: "Até 70 km" }, { icon: "retro", label: "Retrô" }, { icon: "box", label: "Baú" }, { icon: "leaf", label: "Zero gasolina" }],
    specs: [
      { label: "Autonomia", value: "Até 70 km" },
      { label: "Estilo", value: "Retrô" },
      { label: "Baú traseiro", value: "Sim" },
      { label: "Banco", value: "Bege" },
    ],
    stock: 10,
    badge: "Oferta de inauguração",
    images: img("cappuccino"),
    video: vid("cappuccino"),
    colors: [
      { name: "Verde-menta", hex: "#a9dcc6" },
      { name: "Vermelha", hex: "#d8232a", photos: photos("cappuccino", "vermelha", 8) },
      { name: "Rosa", hex: "#f3b6c4", photos: photos("cappuccino", "rosa", 8) },
    ],
  },
  {
    slug: "foston-gt6x",
    name: "Foston GT6X",
    title: "Scooter Elétrica Foston GT6X Até 60 km Farol LED Freio a Disco",
    category: "Scooters elétricas",
    price: 999000,
    color: "Cinza/prata",
    condition: "Novo",
    highlights: ["Até 60 km de autonomia", "Farol em LED", "Freio a disco na roda dianteira"],
    badges: [{ icon: "battery", label: "Até 60 km" }, { icon: "light", label: "Farol LED" }, { icon: "disc", label: "Freio a disco" }, { icon: "leaf", label: "Zero gasolina" }],
    specs: [
      { label: "Autonomia", value: "Até 60 km" },
      { label: "Farol", value: "LED" },
      { label: "Freio dianteiro", value: "A disco" },
    ],
    stock: 10,
    badge: "Oferta de inauguração",
    images: img("foston-gt6x"),
    video: vid("foston-gt6x"),
  },
  {
    // Ficha técnica do anúncio da própria loja no Mercado Livre (MLB5592991609).
    slug: "foston-x15-max",
    name: "Foston X15 Max",
    title: "Scooter Elétrica Foston X15 Max 1000W 32 km/h Até 50 km",
    category: "Scooters elétricas",
    price: 618999,
    color: "Branca",
    condition: "Novo",
    highlights: ["Motor de 1.000 W", "Até 50 km de autonomia", "Velocidade máxima de 32 km/h", "Bateria de lítio 48 V 12 Ah, carrega em 4 horas"],
    badges: [{ icon: "zap", label: "1.000 W" }, { icon: "battery", label: "Até 50 km" }, { icon: "disc", label: "Freio a disco" }, { icon: "leaf", label: "Zero gasolina" }],
    specs: [
      { label: "Marca", value: "Foston" },
      { label: "Modelo", value: "X15 MAX (X13-EX)" },
      { label: "Potência do motor", value: "1.000 W" },
      { label: "Velocidade máxima", value: "32 km/h" },
      { label: "Autonomia", value: "Até 50 km" },
      { label: "Bateria", value: "Lítio 48 V 12 Ah" },
      { label: "Tempo de carga", value: "4 horas" },
      { label: "Rodas", value: "14\"" },
      { label: "Freio", value: "Disco traseiro" },
      { label: "Peso", value: "45 kg" },
      { label: "Carga máxima", value: "100 kg" },
      { label: "Idade mínima recomendada", value: "16 anos" },
    ],
    stock: 3,
    badge: "Oferta de inauguração",
    images: { ...img("foston-x15-max"), white: "/img/cores/foston-x15-max/branca/01.jpg" },
    colors: [
      { name: "Branca", hex: "#f4f4f4", photos: photos("foston-x15-max", "branca", 8) },
      { name: "Preta", hex: "#1c1c1e", photos: photos("foston-x15-max", "preta", 7) },
      { name: "Cinza", hex: "#8b8e93", photos: photos("foston-x15-max", "cinza", 5) },
    ],
    reviews: {
      source: "Mercado Livre",
      url: "https://www.mercadolivre.com.br/moto-eletrica-foston-x15-max-32km-h-preto/p/MLB76780703",
      rating: 4.4,
      total: 33,
      checkedAt: "nov/2026",
      histogram: [24, 4, 1, 2, 2],
      aboutSeller: 4,
      comments: [
        { stars: 5, text: "Top de mais 🙏.", when: "out/2026", photos: av("foston-x15-max", "04") },
        { stars: 5, text: "Então produto vem desmontada,e não vem manual,como montar sozinho.", when: "out/2026", photos: av("foston-x15-max", "02", "03") },
        { stars: 4, text: "", when: "nov/2026", photos: av("foston-x15-max", "05", "06", "07", "08") },
        { stars: 5, text: "Ótima.", when: "out/2026", photos: av("foston-x15-max", "12") },
        { stars: 5, text: "", when: "nov/2026", photos: av("foston-x15-max", "13", "14", "15", "16") },
        { stars: 5, text: "Moto bonita.", when: "out/2026" },
        { stars: 4, text: "Gostei muito anda bem bom equilíbrio bem estável recomendo só a montagem é um pouco complicado más da para montar você mesmo se tiver alguma noção.", when: "nov/2026" },
        { stars: 5, text: "Meus filhos estão amando muito, ela é linda, a bateria dura muito, show de bola.", when: "nov/2026" },
        { stars: 5, text: "Moto elétrica muito boa. Podem comprar sem medo.", when: "nov/2026", photos: av("foston-x15-max", "17") },
        { stars: 5, text: "Ótimo custo benefício.", when: "nov/2026" },
        { stars: 5, text: "Ótima escolha.", when: "nov/2026" },
        { stars: 3, text: "", when: "out/2026", photos: av("foston-x15-max", "18") },
        { stars: 2, text: "", when: "nov/2026", photos: av("foston-x15-max", "19", "20", "21", "22", "23") },
      ],
    },
  },
  // ---------- Modelos novos (fotos reais da loja + foto still de estúdio feita no Magnific a partir delas) ----------
  // Só aparecem no site quando ganham preço e estoque no painel (tabela products). Ficha técnica: só o que a
  // fabricante publica (Conduzza) ou o que se vê nas fotos. Nada de "sem CNH" sem confirmação da loja.
  novo({
    slug: "conduzza-tokyo", name: "Conduzza Tokyo", title: "Scooter Elétrica Conduzza Tokyo 72V 1000W Até 80 km",
    category: "Scooters elétricas", color: "Branca", hex: "#f4f4f4",
    highlights: ["Motor de 1.000 W", "Até 80 km de autonomia", "Bateria 72 V 20 Ah", "Freio a disco hidráulico nas duas rodas", "Baú interno e marcha a ré"],
    badges: [{ icon: "zap", label: "1.000 W" }, { icon: "battery", label: "Até 80 km" }, { icon: "disc", label: "Freio a disco" }, { icon: "leaf", label: "Zero gasolina" }],
    specs: [
      { label: "Marca", value: "Conduzza" }, { label: "Potência do motor", value: "1.000 W" }, { label: "Bateria", value: "72 V 20 Ah" },
      { label: "Velocidade máxima", value: "32 km/h" }, { label: "Autonomia", value: "Até 80 km" }, { label: "Carga máxima", value: "150 kg" },
      { label: "Freios", value: "Disco hidráulico nas duas rodas" }, { label: "Itens", value: "Baú interno, marcha a ré" }, { label: "Fonte da ficha", value: "Site da fabricante (Conduzza)" },
    ],
    reviews: {
      source: "Mercado Livre",
      url: "https://produto.mercadolivre.com.br/MLB-4084298137-scooter-moto-eletrica-conduzza-1000-watts-tokyo-_JM",
      rating: 5, total: 11, checkedAt: "nov/2026",
      histogram: [11, 0, 0, 0, 0],
      aboutSeller: 2,
      comments: [
        { stars: 5, text: "Muito top valeu a pena.", when: "2025", photos: av("conduzza-tokyo", "01") },
        { stars: 5, text: "Ela é perfeita. Amei demais. Parece uma bis.", when: "2025" },
        { stars: 5, text: "Lindo demais amei.", when: "2025", photos: av("conduzza-tokyo", "05") },
        { stars: 5, text: "Bonita, confortável e prática. Bateria durável. Sobe ladeiras íngremes com 1 pessoa (testado com 80 kg), mas com 2 pessoas não sobe.", when: "mar/2026", photos: av("conduzza-tokyo", "06", "08") },
        { stars: 5, text: "Muitoo linda mesmo perfeita.", when: "2025", photos: av("conduzza-tokyo", "09") },
        { stars: 5, text: "Super boa!.", when: "dez/2025" },
        { stars: 5, text: "Scooter maravilhosaaa !! recomendo demais.", when: "abr/2026" },
        { stars: 5, text: "Linda, macia mesmo nos desníveis. Melhor que eu imaginava, amei!.", when: "abr/2026", photos: av("conduzza-tokyo", "10", "11", "12") },
      ],
    },
  }),
  novo({
    slug: "conduzza-vegas", name: "Conduzza Vegas", title: "Scooter Elétrica Chopper Conduzza Vegas 1000W Pneu Largo",
    category: "Scooters elétricas", color: "Verde", hex: "#3f5a35",
    highlights: ["Motor de 1.000 W", "Até 60 km de autonomia", "Bateria de lítio 60 V 20 Ah removível", "Pneus largos 225/40-10", "Banco com encosto e pedaleira"],
    badges: [{ icon: "zap", label: "1.000 W" }, { icon: "battery", label: "Até 60 km" }, { icon: "seat", label: "Encosto" }, { icon: "leaf", label: "Zero gasolina" }],
    specs: [
      { label: "Marca", value: "Conduzza" }, { label: "Potência do motor", value: "1.000 W" }, { label: "Bateria", value: "Lítio (LFP) 60 V 20 Ah, removível" },
      { label: "Velocidade máxima", value: "32 km/h" }, { label: "Autonomia", value: "Até 60 km" }, { label: "Carga máxima", value: "150 kg" },
      { label: "Pneus", value: "225/40-10" }, { label: "Itens", value: "Encosto, pedaleira" }, { label: "Fonte da ficha", value: "Site da fabricante (Conduzza)" },
    ],
  }),
  novo({
    slug: "conduzza-sydney", name: "Conduzza Sydney", title: "Triciclo Elétrico Conduzza Sydney 1000W 3 Lugares com Baú",
    category: "Triciclos elétricos", color: "Branco e preto", hex: "#f4f4f4",
    highlights: ["Três lugares", "Motor de 1.000 W", "Até 60 km de autonomia", "Baú interno, bagageiro com chave e cesto", "Marcha a ré"],
    badges: [{ icon: "seat", label: "3 lugares" }, { icon: "zap", label: "1.000 W" }, { icon: "box", label: "Baú" }, { icon: "leaf", label: "Zero gasolina" }],
    specs: [
      { label: "Marca", value: "Conduzza" }, { label: "Potência do motor", value: "1.000 W" }, { label: "Bateria", value: "60 V 20 Ah" },
      { label: "Velocidade máxima", value: "32 km/h" }, { label: "Autonomia", value: "Até 60 km" }, { label: "Carga máxima", value: "180 kg" },
      { label: "Lugares", value: "3" }, { label: "Itens", value: "Baú interno, bagageiro com chave, cesto, marcha a ré" }, { label: "Fonte da ficha", value: "Site da fabricante (Conduzza)" },
    ],
  }),
  novo({
    slug: "conduzza-rio", name: "Conduzza Rio", title: "Scooter Elétrica Conduzza Rio 800W com Cesto",
    category: "Scooters elétricas", color: "Prata", hex: "#b9bcc4",
    highlights: ["Motor de 800 W", "Até 40 km de autonomia", "Bateria de lítio 48 V 20 Ah removível", "Cesto dianteiro", "Banco com regulagem de altura e pedaleira"],
    badges: [{ icon: "zap", label: "800 W" }, { icon: "battery", label: "Até 40 km" }, { icon: "basket", label: "Cesto" }, { icon: "leaf", label: "Zero gasolina" }],
    specs: [
      { label: "Marca", value: "Conduzza" }, { label: "Potência do motor", value: "800 W" }, { label: "Bateria", value: "Lítio (LFP) 48 V 20 Ah, removível" },
      { label: "Velocidade máxima", value: "32 km/h" }, { label: "Autonomia", value: "Até 40 km" }, { label: "Carga máxima", value: "120 kg" },
      { label: "Itens", value: "Cesto, banco com regulagem de altura, pedaleira" }, { label: "Fonte da ficha", value: "Site da fabricante (Conduzza)" },
    ],
  }),
  novo({
    slug: "foston-cesta-dois-lugares", name: "Foston com Cesta", title: "Scooter Elétrica Foston Branca com Cesta e Dois Lugares",
    category: "Scooters elétricas", color: "Branca", hex: "#f4f4f4",
    highlights: ["Cesta dianteira", "Banco para duas pessoas com encosto", "Painel digital", "Zero gasolina: você só carrega a bateria"],
    badges: [{ icon: "basket", label: "Cesta" }, { icon: "seat", label: "2 lugares" }, { icon: "leaf", label: "Zero gasolina" }],
    specs: [{ label: "Marca", value: "Foston" }, { label: "Cesta dianteira", value: "Sim" }, { label: "Lugares", value: "2, com encosto" }],
  }),
  novo({
    slug: "mini-chopper-pneu-largo", name: "Mini Chopper Pneu Largo", title: "Scooter Elétrica Mini Chopper Pneu Largo New E-Bike",
    category: "Scooters elétricas", color: "Preta com pneus azuis", hex: "#1c1c1e",
    highlights: ["Pneus largos", "Banco com encosto", "Farol redondo", "Freio a disco dianteiro", "Zero gasolina: você só carrega a bateria"],
    badges: [{ icon: "seat", label: "Encosto" }, { icon: "disc", label: "Freio a disco" }, { icon: "leaf", label: "Zero gasolina" }],
    specs: [{ label: "Marca", value: "New E-Bike" }, { label: "Pneus", value: "Largos" }, { label: "Encosto", value: "Sim" }],
  }),
  novo({
    slug: "fat-bike-banco-marrom", name: "Fat Bike Elétrica", title: "Bicicleta Elétrica Fat Bike Banco Marrom New E-Bike",
    category: "Bicicletas elétricas", color: "Preta com banco marrom", hex: "#1c1c1e",
    highlights: ["Pneus fat (largos)", "Banco marrom comprido", "Pedais", "Suspensão traseira", "Painel digital"],
    badges: [{ icon: "seat", label: "Banco longo" }, { icon: "leaf", label: "Zero gasolina" }],
    specs: [{ label: "Marca", value: "New E-Bike" }, { label: "Pneus", value: "Fat (largos)" }, { label: "Pedais", value: "Sim" }],
  }),
  novo({
    slug: "triciclo-chopper", name: "Triciclo Chopper", title: "Triciclo Elétrico Chopper com Cesto Traseiro",
    category: "Triciclos elétricos", color: "Preto", hex: "#1c1c1e",
    highlights: ["Três rodas: mais estabilidade", "Cesto traseiro", "Pneus largos", "Painel digital"],
    badges: [{ icon: "basket", label: "Cesto" }, { icon: "leaf", label: "Zero gasolina" }],
    specs: [{ label: "Marca", value: "Shineray" }, { label: "Rodas", value: "3" }, { label: "Cesto traseiro", value: "Sim" }],
  }),
  novo({
    slug: "scooter-urbana-branca", name: "Scooter Urbana Branca", title: "Scooter Elétrica Urbana Branca com Pedais",
    category: "Scooters elétricas", color: "Branca", hex: "#f4f4f4",
    highlights: ["Banco para duas pessoas com encosto", "Pedais", "Zero gasolina: você só carrega a bateria"],
    badges: [{ icon: "seat", label: "2 lugares" }, { icon: "leaf", label: "Zero gasolina" }],
    specs: [{ label: "Pedais", value: "Sim" }, { label: "Lugares", value: "2, com encosto" }],
  }),
  // ---------- Bikes elétricas novas (dados passados pelo dono; foto por cor em /img/novos/<slug>/<cor>/) ----------
  bike({
    slug: "bike-blulory-800w", name: "Bike Elétrica Blulory 800W", title: "Bicicleta Elétrica Blulory 800W Bateria de Chumbo Até 45 km Quadro de Alumínio",
    category: "Bicicletas elétricas", depots: ["montes-claros"],
    cores: [{ name: "Azul", hex: "#3d6fc9", dir: "azul", n: 2 }, { name: "Rosa", hex: "#ec7fae", dir: "rosa", n: 2 }],
    highlights: ["Motor de 800 W", "Até 45 km de autonomia", "Velocidade de até 32 km/h", "Quadro de alumínio", "Cesta dianteira"],
    badges: [{ icon: "zap", label: "800 W" }, { icon: "battery", label: "Até 45 km" }, { icon: "basket", label: "Cesta" }, { icon: "leaf", label: "Zero gasolina" }],
    specs: [
      { label: "Marca", value: "Blulory" }, { label: "Potência do motor", value: "800 W" }, { label: "Bateria", value: "Chumbo" },
      { label: "Autonomia", value: "Até 45 km" }, { label: "Velocidade máxima", value: "Até 32 km/h" }, { label: "Quadro", value: "Alumínio" },
    ],
  }),
  bike({
    slug: "ibike-600w", name: "iBike 600W", title: "Bicicleta Elétrica iBike 600W Bateria de Lítio 48V 24Ah Até 60 km Painel Digital",
    category: "Bicicletas elétricas",
    cores: [{ name: "Vermelha", hex: "#d92b2b", dir: "vermelha", n: 2 }, { name: "Branca", hex: "#f4f4f4", dir: "branca", n: 1 }, { name: "Preta", hex: "#1c1c1e", dir: "preta", n: 1 }],
    colorNote: "As fotos da branca e da preta são ilustrativas: foram montadas a partir da foto da vermelha. É o mesmo modelo, só muda a cor.",
    highlights: ["Motor de 600 W", "Bateria de lítio 48 V 24 Ah", "Até 60 km de autonomia", "Painel digital", "Ligação por NFC", "Alarme antifurto", "Quadro de alumínio"],
    badges: [{ icon: "zap", label: "600 W" }, { icon: "battery", label: "Até 60 km" }, { icon: "basket", label: "Cesta" }, { icon: "leaf", label: "Zero gasolina" }],
    specs: [
      { label: "Marca", value: "iBike" }, { label: "Potência do motor", value: "600 W" }, { label: "Bateria", value: "Lítio 48 V 24 Ah" },
      { label: "Autonomia", value: "Até 60 km" }, { label: "Quadro", value: "Alumínio" }, { label: "Painel", value: "Digital" },
      { label: "Ligação", value: "Por NFC" }, { label: "Alarme", value: "Antifurto" },
    ],
  }),
  bike({
    slug: "bike-goat-1000w-v8-pro", name: "Bike Goat 1000W V8 Pro", title: "Bicicleta Elétrica Goat 1000W V8 Pro Freio a Disco Suspensão Reforçada Câmbio Shimano",
    category: "Bicicletas elétricas",
    // Estoque do pátio em 17/12/2026: só a preta (4 un.). Branca e prata não há; volte a listar quando chegarem.
    cores: [{ name: "Preta", hex: "#1c1c1e", dir: "preta", n: 2 }],
    highlights: ["Motor de 1.000 W", "Bateria 48 V 24 Ah", "Até 50 km de autonomia", "Freios a disco", "Suspensão reforçada", "Passador de marcha Shimano", "Rodas de liga leve", "Ligação por NFC"],
    badges: [{ icon: "zap", label: "1.000 W" }, { icon: "battery", label: "Até 50 km" }, { icon: "disc", label: "Freio a disco" }, { icon: "leaf", label: "Zero gasolina" }],
    specs: [
      { label: "Marca", value: "Goat" }, { label: "Modelo", value: "V8 Pro" }, { label: "Potência do motor", value: "1.000 W" }, { label: "Quadro", value: "Alumínio" },
      { label: "Bateria", value: "48 V 24 Ah" }, { label: "Autonomia", value: "Até 50 km" }, { label: "Freios", value: "A disco" }, { label: "Suspensão", value: "Reforçada" },
      { label: "Passador de marcha", value: "Shimano" }, { label: "Rodas", value: "Liga leve" }, { label: "Ligação", value: "Por NFC" },
    ],
  }),
  bike({
    slug: "bike-4e-1000w", name: "Bike Elétrica 4E 1000W", title: "Bicicleta Elétrica 4E Quatro E 1000W Bateria de Lítio 48V 20Ah Até 50 km Painel Digital",
    category: "Bicicletas elétricas",
    // Estoque do pátio em 17/12/2026: preta (12 un.) e cinza (5 un.). Branca não há; volte a listar quando chegar.
    cores: [{ name: "Preta", hex: "#1c1c1e", dir: "preta", n: 3 }, { name: "Cinza", hex: "#8b8e93", dir: "cinza", n: 3 }],
    highlights: ["Motor de 1.000 W", "Bateria de lítio 48 V 20 Ah", "Até 50 km de autonomia", "Painel digital", "Alarme", "Cesta dianteira", "Banco com encosto"],
    badges: [{ icon: "zap", label: "1.000 W" }, { icon: "battery", label: "Até 50 km" }, { icon: "basket", label: "Cesta" }, { icon: "seat", label: "Encosto" }],
    specs: [
      { label: "Marca", value: "4E (Quatro E)" }, { label: "Potência do motor", value: "1.000 W" }, { label: "Bateria", value: "Lítio 48 V 20 Ah" },
      { label: "Autonomia", value: "Até 50 km" }, { label: "Painel", value: "Digital" }, { label: "Alarme", value: "Sim" },
    ],
  }),
];

/** Modelo novo com as fotos da loja: still de estúdio (01) + 5 fotos reais (02 a 06). Preço e estoque vêm do banco. */
function novo(d: Pick<Product, "slug" | "name" | "title" | "category" | "color" | "highlights" | "badges" | "specs"> & { hex: string; reviews?: MarketplaceReviews }): Product {
  const fotos = Array.from({ length: 6 }, (_, i) => `/img/novos/${d.slug}/${String(i + 1).padStart(2, "0")}.jpg`);
  const { hex, ...rest } = d;
  return {
    ...rest, price: 0, condition: "Novo", stock: 0, badge: "Novidade",
    images: { white: fotos[0]!, studio: fotos[0]!, street: fotos[1]! },
    colors: [{ name: d.color, hex, photos: fotos }],
  };
}

/** Modelo novo com fotos por cor (/img/novos/<slug>/<dir>/NN.jpg). Preço e estoque vêm do banco. */
function bike(d: Omit<Product, "price" | "condition" | "stock" | "badge" | "images" | "colors" | "color"> & { cores: { name: string; hex: string; dir: string; n: number }[] }): Product {
  const { cores, ...rest } = d;
  const colors: ProductColor[] = cores.map((c) => ({
    name: c.name, hex: c.hex,
    photos: Array.from({ length: c.n }, (_, i) => `/img/novos/${d.slug}/${c.dir}/${String(i + 1).padStart(2, "0")}.jpg`),
  }));
  const first = colors[0]!.photos![0]!;
  return { ...rest, price: 0, condition: "Novo", stock: 0, badge: "Novidade", color: colors[0]!.name, images: { white: first, studio: first, street: colors[0]!.photos![1] ?? first }, colors };
}

export const getProduct = (slug: string) => products.find((p) => p.slug === slug);
/** Galpões que têm o modelo (todos, quando o cadastro não restringe). */
export const productDepots = (slug: string): string[] => getProduct(slug)?.depots ?? [...depotSlugs];
