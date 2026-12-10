// Igual a tests/payload.mjs, mas com o teto da amostra como parâmetro (experimento de custo).
import { readFileSync, writeFileSync } from 'node:fs';
import { parseConversa } from '../../public/assets/js/parser.js';
import { calcularStats, statsParaIA } from '../../public/assets/js/stats.js';
import { montarAmostra } from '../../public/assets/js/amostra.js';
const [arq, tema = 'retrospectiva', tom = 'engracado', duracao = '20', limite = '45000'] = process.argv.slice(2);
const { mensagens } = parseConversa(readFileSync(arq, 'utf8'));
const am = montarAmostra(mensagens, { tema, limite: +limite });
writeFileSync(process.stdout.fd, JSON.stringify({ modo: 'video', tema, tom, duracao: +duracao, sessao: 'teste', amostra: am.texto, stats: statsParaIA(calcularStats(mensagens)), direcionamento: '' }));
