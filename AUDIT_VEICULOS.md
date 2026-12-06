# Auditoria visual dos veículos — Rally Forge (veiculos-26)

Escopo: **somente** materiais, shading, acabamento e correção de defeitos dos 10 veículos já existentes.
Nada de cenário, pista, UI, gameplay, física, câmera ou veículos novos foi criado/alterado.
Cópia de segurança dos arquivos originais: `backup_original/` (commit `0d90b61`).

## Problemas encontrados (antes)

| # | Área | Problema | Veículos |
|---|------|----------|----------|
| 1 | Pintura | `metalness 0.33` em tinta sólida → aspecto de plástico acinzentado/“brinquedo”; sem casca de laranja; ruído de normal a 520 Hz sem filtro (granulado/aliasing) | todos |
| 2 | Pintura | Mistura triplanar com expoente 6 → faixas borradas/esticadas da textura da pintura nas transições lateral/topo (visível no para-lama) | todos |
| 3 | Pintura | Normal de sujeira somada em espaço do mundo a uma normal em espaço de vista (erro de espaço) | todos |
| 4 | Pintura | Sujeira só por altura; sem lama nos arcos, sem poeira em superfícies horizontais, sem marcas de água, sem riscos | todos |
| 5 | Vidros | Opacidade fixa, sem Fresnel → vidro “chapado”; vidro traseiro quase opaco | todos |
| 6 | Vidros | Botão “Vidros / retrovisor” sem âncora de câmera (view quebrava com erro) | todos |
| 7 | Faróis/lanternas | Refletores em cromo espelhado (reflexo exagerado, sem profundidade) | todos |
| 8 | Spoilers | Endplates em forma de “seta” (borda frontal subindo, ~0.7 h) projetando acima da asa; perfil com camber **para cima** (perfil de sustentação, não de downforce) | gt/twin: Sedan, Turbo, Wide, Asphalt, Prototype |
| 9 | Spoiler de teto | Largura 0.15 m maior que o painel do teto → lâminas penduradas fora do teto | Hatch |
| 10 | Pneus | Borracha só com ruído de bump (sem microtextura real); laterais sem variação de roughness; pneus de terra sem película de poeira | todos |
| 11 | Rodas | Aros pintados com `metalness 0.9` (aspecto cromado) — aros brancos/pretos pareciam metal bruto; barril interno claro demais | todos |
| 12 | Plásticos | Textura procedural de ruído branco (sem grão real) | todos |
| 13 | Fibra de carbono | Trama procedural 2×2 de baixa resolução, sem normal map | todos |

## Correções aplicadas

* **Pintura** (`materials.ts › makePaint`): base dielétrica (metalness 0) + clearcoat; flake metálico esparso e filtrado por distância; casca de laranja **só no clearcoat** (normal ~18 mm, desvanece com a distância); micro-riscos multidirecionais; variação de roughness controlada; poeira nas superfícies horizontais; lama projetada ao redor/atrás dos arcos das rodas (dependente de `spec.dirt`); marcas de água minerais nas laterais; expoente triplanar 6→10 (menos esticamento). Cores originais preservadas.
* **Vidros**: tinta + Fresnel (refletivo em ângulo rasante, transparente de frente) mantendo visibilidade do interior; anchor da câmera “Vidros / retrovisor” criado.
* **Faróis / lanternas**: novo material `MI_Reflector_VapourAluminium` (alumínio vaporizado, levemente texturizado) nos refletores, bowls e backplates. Desenho original preservado.
* **Spoilers**: perfil aerodinâmico com camber invertido; endplates redesenhados (placa trapezoidal, mais alta no bordo de fuga, cantos suavizados, centrada na ponta da lâmina); spoiler de teto agora rente às bordas do painel do teto.
* **Pneus**: normal + roughness reais de borracha (ambientCG **Rubber004**, CC0), tinta de composto por tipo (asfalto/cascalho/lama), laterais com roughness real e película de poeira em terra.
* **Rodas/freios**: aros pintados deixam de ser metálicos (acabamento “painted” vs “anodised/machined” detectado pela cor); barril interno escurecido; disco, pinça e mola com roughness/clearcoat realistas.
* **Plásticos / borracha / carbono**: grão fino real (Rubber004) em plásticos e borrachas; **fibra de carbono real** (ambientCG **Fabric004**, CC0: color + normal + roughness) com clearcoat controlado.

## Texturas externas (licença)

| Mapa | Fonte | Licença |
|------|-------|---------|
| Rubber004 (normal GL, roughness) | ambientCG | CC0 1.0 — uso comercial livre |
| Fabric004 (color, normal GL, roughness) — trama de carbono | ambientCG | CC0 1.0 — uso comercial livre |

Redimensionadas para 512–1024 px (JPEG) em `src/three/assets/`.

## Não modificado (qualidade satisfatória / fora de escopo)

Silhueta, dimensões, geometria da carroceria, rodas (desenho), interior (geometria), iluminação do viewer, controles e câmera.

## Capturas comparativas

`comparativo/antes` e `comparativo/depois` — mesmo viewer, mesma câmera (`setView`), mesma iluminação, render sem tween (câmera instantânea) em Chromium headless/SwiftShader. Cobrem frente 3/4, traseira 3/4 (spoilers), rodas/pneus e interior/vidros.

## Verificação

* `npm run build` conclui sem erros.
* Inspeção visual em: Hatch (01), Sedan (02), Turbo (04), Asphalt (08), Prototype (10) — spoilers, endplates, pneus, rodas, lama de arco, retrovisor e vidros.
* Pendente de verificação visual individual (mesmo código/materiais, porém não capturados): Coupe, Classic, Widebody, Gravel e Mountain.

---

## Rodada 2 — acabamento, desgaste e 4 novos veículos

### Correções
| # | Problema | Causa | Correção |
|---|----------|-------|----------|
| 1 | Malha (topologia) visível / faces chapadas nos para-lamas e traseira | `loft()` devolve geometria **não indexada**; depois da deformação do bico/traseira, `computeVertexNormals()` gerava **normais planas por triângulo** | Normais refeitas com `toCreasedNormals(geo, 1.12 rad)`: painéis lisos, só as arestas duras reais ficam vincadas (`car.ts`) |
| 2 | Linha preta 3D flutuando sobre o capô | Tubo `Hood_Shutline` (raio 2,8 mm) em volta do capô, fora da superfície | Tubo removido. A fresta do capô agora é **pintada rente à chapa** no shader (`uHood`), com anti-aliasing por `fwidth` |
| 3 | Áreas chapadas / sem graça | Pintura sem oclusão de contato e sem variação de superfície | AO falso nas soleiras e nos lábios dos arcos, camadas suaves de desgaste |

### Desgaste (shader da pintura, `materials.ts`)
Controlado por `spec.wear` (0..1; padrão 0.6; gravel 0.95, mountain 0.9, classic 0.85, asphalt 0.4).
* **Arranhões** em 3 escalas (hairline aleatórios, afunilados), mais densos na parte de baixo e na traseira, com manchas aleatórias pelo resto da carroceria.
* **Abrasão** esfregada nas saias e no para-choque traseiro (riscos alongados no sentido do carro).
* **Micro-lascas** (pedrinhas) no nariz e na parte baixa.
* **Camadas suaves**: desbotamento solar nas superfícies horizontais e névoa fina de polimento no verniz.
* Plásticos e pretos acetinados/brilhantes ganharam mapa de roughness/bump com riscos (`scuffTex`).

### Novos veículos (11–14), mesmo padrão dos anteriores, mais agressivos
| # | Nome | Cores | Arte |
|---|------|-------|------|
| 11 | Rally Reaper R1 — Crimson Reaper | preto & vermelho | `wrap_crimson.jpg` |
| 12 | Rally Nightshade Viper | roxo, azul & preto | `wrap_violet.jpg` |
| 13 | Rally Blue Thunder | azul cobalto & preto | `wrap_cobalt.jpg` |
| 14 | Rally Toxic Mamba | verde esmeralda & preto | `wrap_toxic.jpg` |

Cada um tem dimensões próprias (mais baixos e largos), asas, canards, rodas pretas/escuras com pinças na cor do tema e dinâmica de pilotagem própria.
