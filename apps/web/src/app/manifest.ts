import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ChocaBeca · Chocadeira Automatizada",
    short_name: "ChocaBeca",
    description: "Monitoramento da chocadeira em tempo real. Projeto de extensão do IFSertãoPB.",
    start_url: "/painel",
    display: "standalone",
    background_color: "#FDF7E6",
    theme_color: "#016B2F",
    lang: "pt-BR",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/brand/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icone-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
