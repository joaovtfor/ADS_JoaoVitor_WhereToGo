import { describe, expect, it } from "vitest";
import { celulaCsv, montarCsv, nomeArquivoCsv, respostaCsv, sha256 } from "@/lib/csv";

describe("CSV dos relatórios (Etapa 4)", () => {
  it("escapa aspas, separador e quebras de linha", () => {
    expect(celulaCsv('Disse "oi"; tchau')).toBe('"Disse ""oi""; tchau"');
    expect(celulaCsv("linha 1\nlinha 2")).toBe('"linha 1\nlinha 2"');
    expect(celulaCsv("simples")).toBe("simples");
    expect(celulaCsv(null)).toBe("");
    expect(celulaCsv(-5)).toBe("-5");
  });

  it("neutraliza fórmulas em texto digitado (CSV injection), sem mexer em números", () => {
    expect(celulaCsv("=HIPERLINK(\"http://x\")")).toBe("\"'=HIPERLINK(\"\"http://x\"\")\"");
    expect(celulaCsv("+55 54 9999")).toBe("'+55 54 9999");
    expect(celulaCsv("-desconto")).toBe("'-desconto");
    expect(celulaCsv("@SOMA(A1)")).toBe("'@SOMA(A1)");
    expect(celulaCsv(-20)).toBe("-20");
  });

  it("monta o arquivo com BOM, separador ';' e CRLF, e o hash bate com o conteúdo", () => {
    const csv = montarCsv(["a", "1"], [["b", null]]);
    expect(csv).toBe("﻿a;1\r\nb;\r\n");
    expect(sha256(csv)).toMatch(/^[0-9a-f]{64}$/);
    expect(sha256(csv)).toBe(sha256(montarCsv(["a", "1"], [["b", null]])));
    expect(sha256(csv)).not.toBe(sha256(montarCsv(["a", "2"], [["b", null]])));
  });

  it("recusa linha com menos colunas que o cabeçalho (o Excel perderia dados na importação)", () => {
    expect(() => montarCsv(["a", "b"], [["só uma"]])).toThrow(/1 colunas/);
  });

  it("monta o nome do download com título, abrangência e período, sem caracteres proibidos no Windows", () => {
    expect(nomeArquivoCsv("WhereToGo", "Prestação de contas", "Todos os abrigos", "01/12/2026 a 22/12/2026")).toBe(
      "WhereToGo - Prestação de contas - Todos os abrigos - 01-12-2026 a 22-12-2026.csv",
    );
    expect(nomeArquivoCsv('Cheia: "rio"\r\n <Norte>|?*', "")).toBe("Cheia- rio Norte.csv");
    expect(nomeArquivoCsv("a".repeat(150))).toHaveLength(64);
    // Emoji na posição do corte: partido ao meio, o cabeçalho HTTP falharia.
    const comEmoji = nomeArquivoCsv(`${"a".repeat(59)}🌧️ chuva`);
    expect(() => respostaCsv("x", comEmoji)).not.toThrow();
  });

  it("envia o nome com acentos em filename* e uma versão sem acentos em filename", () => {
    const nome = nomeArquivoCsv("Prestação de contas", "D'Ávila (sede)");
    const disposicao = respostaCsv("x", nome).headers.get("content-disposition")!;
    expect(disposicao).toContain('filename="Prestacao de contas - D_Avila (sede).csv"');
    const codificado = /filename\*=UTF-8''([^;]+)$/.exec(disposicao)![1]!;
    expect(codificado).not.toMatch(/['()*]/);
    expect(decodeURIComponent(codificado)).toBe(nome);
  });
});
