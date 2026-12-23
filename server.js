/**
 * Servidor do aplicativo "Contenção de Encostas NBR".
 *
 * Fluxo:
 *   1. O usuário envia a topografia do terreno e o projeto desejado
 *      (PDF, JPEG ou PNG) + parâmetros opcionais do formulário.
 *   2. A IA (Google Gemini) lê os documentos e extrai os parâmetros geotécnicos.
 *   3. Os parâmetros do formulário têm prioridade sobre os extraídos pela IA.
 *   4. O motor determinístico NBR (lib/nbr.js) gera o anteprojeto.
 *   5. A IA redige o memorial descritivo; sem API key, usa-se um template.
 */

'use strict';

require('dotenv').config();

const path = require('path');
const express = require('express');
const multer = require('multer');

const { gerarProjetoContencao, SOLOS, SOBRECARGA_USO } = require('./lib/nbr');
const { gerarExecutivo } = require('./lib/executivo');
const { gerarDesenhos } = require('./lib/desenhos');
const ai = require('./lib/ai');

const app = express();
const PORT = process.env.PORT || 3000;

const TIPOS_ACEITOS = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 500 * 1024 * 1024, files: 2 },
  fileFilter: (req, file, cb) => {
    if (TIPOS_ACEITOS.includes(file.mimetype)) return cb(null, true);
    cb(new Error(`Tipo de arquivo não aceito (${file.mimetype}). Envie PDF, JPEG ou PNG.`));
  }
});

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Metadados para o frontend montar os selects
app.get('/api/opcoes', (req, res) => {
  res.json({
    solos: Object.entries(SOLOS).map(([chave, s]) => ({ chave, nome: s.nome })),
    usos: Object.keys(SOBRECARGA_USO),
    iaDisponivel: ai.clienteDisponivel(),
    modelo: ai.clienteDisponivel() ? ai.modeloAtual() : null
  });
});

/**
 * POST /api/analisar
 * multipart/form-data:
 *   topografia: arquivo (PDF/JPEG/PNG) — planta topográfica ou foto do terreno
 *   projeto:    arquivo (PDF/JPEG/PNG) — projeto final desejado
 *   demais campos: parâmetros opcionais (têm prioridade sobre a leitura da IA)
 */
app.post(
  '/api/analisar',
  upload.fields([{ name: 'topografia', maxCount: 1 }, { name: 'projeto', maxCount: 1 }]),
  async (req, res) => {
    try {
      const arquivoTopografia = req.files?.topografia?.[0] || null;
      const arquivoProjeto = req.files?.projeto?.[0] || null;
      const form = req.body || {};

      if (!arquivoTopografia && !arquivoProjeto && !form.alturaTalude_m) {
        return res.status(400).json({
          erro: 'Envie ao menos a topografia do terreno (PDF/JPEG/PNG) ou informe a altura do talude no formulário.'
        });
      }

      // ---- Etapa 1: análise dos documentos pela IA (quando houver) ----------
      let extracao = null;
      let statusIA = { extracao: 'nao-executada', memorial: 'nao-executado' };

      if ((arquivoTopografia || arquivoProjeto) && ai.clienteDisponivel()) {
        const r = await ai.extrairParametros({
          arquivoTopografia,
          arquivoProjeto,
          descricaoUsuario: form.descricao || null
        });
        if (r.ok) {
          extracao = r.dados;
          statusIA.extracao = 'ok';
        } else {
          statusIA.extracao = `falhou: ${r.motivo}`;
        }
      } else if (!ai.clienteDisponivel()) {
        statusIA.extracao = 'indisponivel (ANTHROPIC_API_KEY não configurada)';
      }

      // ---- Etapa 2: consolidação dos parâmetros -----------------------------
      // Prioridade: formulário do usuário > extração da IA > padrão do motor.
      const val = (campoForm, campoIA, conv = v => v) => {
        if (form[campoForm] !== undefined && form[campoForm] !== '') return conv(form[campoForm]);
        if (extracao && extracao[campoIA] !== undefined && extracao[campoIA] !== null) return extracao[campoIA];
        return undefined;
      };
      const bool = v => v === true || v === 'true' || v === 'on' || v === '1' || v === 'sim';

      const parametros = {
        alturaTalude_m: val('alturaTalude_m', 'alturaTalude_m', Number),
        inclinacaoTalude_graus: val('inclinacaoTalude_graus', 'inclinacaoTalude_graus', Number),
        inclinacaoTerrapleno_graus: form.inclinacaoTerrapleno_graus ? Number(form.inclinacaoTerrapleno_graus) : 0,
        extensao_m: val('extensao_m', 'extensao_m', Number),
        situacao: val('situacao', 'situacao'),
        tipoSolo: val('tipoSolo', 'tipoSoloProvavel'),
        usoPrevisto: val('usoPrevisto', 'usoPrevisto'),
        sobrecargaAdicional_kPa: form.sobrecargaAdicional_kPa ? Number(form.sobrecargaAdicional_kPa) : 0,
        aguaPresente: form.aguaPresente !== undefined ? bool(form.aguaPresente) : extracao?.aguaPresente,
        profundidadeNA_m: form.profundidadeNA_m ? Number(form.profundidadeNA_m) : null,
        espacoDisponivel: form.espacoDisponivel !== undefined ? bool(form.espacoDisponivel) : extracao?.espacoDisponivel,
        acessoRestrito: form.acessoRestrito !== undefined ? bool(form.acessoRestrito) : extracao?.acessoRestrito,
        riscoVidas: val('riscoVidas', 'riscoVidas'),
        riscoMateriais: val('riscoMateriais', 'riscoMateriais'),
        // Sondagem (JSON) e modo Canadá — ver README (API).
        camadas: (() => { try { return form.camadas ? JSON.parse(form.camadas) : []; } catch (e) { return []; } })(),
        jurisdicao: form.jurisdicao || 'BR',
        fsAlvo: form.fsAlvo, usoSoloOntario: form.usoSoloOntario,
        distanciaRioPe_m: form.distanciaRioPe_m, larguraLeito_m: form.larguraLeito_m, erosaoPeManual_m: form.erosaoPeManual_m,
        erosaoAtiva: bool(form.erosaoAtiva), inclinacaoProposta_graus: form.inclinacaoProposta_graus, pga_g: form.pga_g
      };

      // ---- Etapa 3: motor determinístico NBR + projeto executivo ------------
      const projeto = gerarProjetoContencao(parametros);
      const executivo = gerarExecutivo(projeto);
      const desenhos = gerarDesenhos(projeto, executivo);

      // ---- Etapa 4: memorial descritivo -------------------------------------
      let memorial;
      if (ai.clienteDisponivel()) {
        const m = await ai.gerarMemorial({ projeto, extracao, descricaoUsuario: form.descricao || null });
        if (m.ok) {
          memorial = m.memorial;
          statusIA.memorial = 'ok';
        } else {
          memorial = ai.memorialOffline(projeto);
          statusIA.memorial = `falhou: ${m.motivo} (usado template)`;
        }
      } else {
        memorial = ai.memorialOffline(projeto);
        statusIA.memorial = 'template (IA indisponível)';
      }

      res.json({
        statusIA,
        arquivosAnalisados: {
          topografia: arquivoTopografia ? arquivoTopografia.originalname : null,
          projeto: arquivoProjeto ? arquivoProjeto.originalname : null
        },
        leituraIA: extracao,
        projeto,
        executivo,
        desenhos,
        memorial
      });
    } catch (err) {
      console.error('[api/analisar]', err);
      res.status(500).json({ erro: 'Falha ao processar a análise.', detalhe: err.message });
    }
  }
);

// Tratamento de erros do multer (tamanho/tipo de arquivo)
app.use((err, req, res, next) => {
  if (err) return res.status(400).json({ erro: err.message });
  next();
});

app.listen(PORT, () => {
  console.log(`Contenção de Encostas NBR — servidor em http://localhost:${PORT}`);
  console.log(`Análise por IA: ${ai.clienteDisponivel() ? `ativa (modelo: ${ai.modeloAtual()})` : 'INATIVA — defina GEMINI_API_KEY no .env'}`);
});

module.exports = app;
