import { createHash } from "node:crypto";

// CSV para planilhas em português: separador ";" (o Excel pt-BR usa a vírgula
// como decimal) e BOM UTF-8 para os acentos abrirem certo.
//
// O arquivo é só a tabela: cabeçalho na primeira linha e todas as linhas com as
// mesmas colunas. O Excel (Dados > De Texto/CSV) conta as colunas pela primeira
// linha: um título ali fazia a importação trazer só a coluna A. O que
// identifica o relatório vai no nome do arquivo (`nomeArquivoCsv`).

export type CelulaCsv = string | number | null | undefined;

const SEPARADOR = ";";
const BOM = "﻿";

/**
 * Uma célula: números como estão; texto entre aspas quando precisa. Texto que
 * começa com = + - @ (ou tabulação/retorno) ganha um apóstrofo na frente: sem
 * isso, uma observação digitada como "=HIPERLINK(...)" viraria fórmula ao abrir
 * a planilha (CSV injection).
 */
export function celulaCsv(valor: CelulaCsv): string {
  if (valor === null || valor === undefined) return "";
  if (typeof valor === "number") return Number.isFinite(valor) ? String(valor) : "";
  let texto = valor;
  if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
  return /[";\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/** Monta o arquivo inteiro: cabeçalho e dados (com BOM e quebras CRLF, o padrão das planilhas). */
export function montarCsv(colunas: readonly string[], linhas: CelulaCsv[][]): string {
  const errada = linhas.find((linha) => linha.length !== colunas.length);
  if (errada) throw new Error(`Linha do CSV com ${errada.length} colunas; o cabeçalho tem ${colunas.length}.`);
  return BOM + [colunas, ...linhas].map((linha) => linha.map(celulaCsv).join(SEPARADOR)).join("\r\n") + "\r\n";
}

/** Nome de evento ou de abrigo tem até 150 caracteres; o caminho no Windows, 260. */
const LIMITE_PARTE_NOME = 60;

/**
 * Nome do download com o que identifica o relatório: "WhereToGo - Prestação de
 * contas - Todos os abrigos - 01-12-2026 a 22-12-2026.csv". Tira o que o
 * Windows não aceita em nome de arquivo (as barras das datas viram hífen).
 */
export function nomeArquivoCsv(...partes: string[]): string {
  const limpas = partes
    .map((parte) =>
      // Array.from corta por caractere: `slice` no texto partiria um emoji ao meio.
      Array.from(
        parte
          .replace(/[\\/:]/g, "-")
          .replace(/[*?"<>|\p{Cc}]/gu, " ")
          .replace(/\s+/g, " ")
          .trim(),
      )
        .slice(0, LIMITE_PARTE_NOME)
        .join("")
        .trim(),
    )
    .filter(Boolean);
  return `${limpas.join(" - ")}.csv`;
}

/**
 * `filename*` (RFC 5987) leva o nome com acentos; `filename`, sem acentos, é a
 * reserva para quem não o entende.
 */
function disposicaoAnexo(nomeArquivo: string): string {
  const reserva = nomeArquivo.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\w .()-]/g, "_");
  const codificado = encodeURIComponent(nomeArquivo).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${reserva}"; filename*=UTF-8''${codificado}`;
}

/** SHA-256 (hex) do conteúdo exatamente como é entregue. */
export function sha256(conteudo: string): string {
  return createHash("sha256").update(conteudo, "utf8").digest("hex");
}

/** Resposta de download com o hash no cabeçalho (o painel mostra para conferência). */
export function respostaCsv(conteudo: string, nomeArquivo: string, hash = sha256(conteudo)): Response {
  return new Response(conteudo, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": disposicaoAnexo(nomeArquivo),
      "X-Conteudo-SHA256": hash,
      "Cache-Control": "private, no-store",
    },
  });
}
