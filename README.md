# Holyrics Web

Projeção de Bíblia e louvores para igreja, 100% front-end (HTML/CSS/JS puro).

## Como abrir
- Dê dois cliques em `index.html` (Chrome ou Edge), ou hospede no GitHub Pages / `python -m http.server`.
- Recomendado Chrome/Edge: a posição automática no 2º monitor usa a Window Management API.

## Modo Estender (2 monitores)
1. Windows: `Win+P` → **Estender**.
2. No painel, clique **Abrir Projeção** e permita "Gerenciamento de janelas" quando o navegador pedir.
3. A janela abre no 2º monitor. **Clique duas vezes nela (ou tecle F)** para tela cheia.
4. Se o navegador não suportar, arraste a janela para o 2º monitor e tecle F11/F.
5. Se aparecer "popup bloqueado", permita popups para o site e clique de novo.

## Layout (estilo Holyrics)
- **Coluna esquerda (sempre visível):** slides do item atual (versículos ou estrofes), prévia da projeção, botões Anterior/Próximo, Preto, Branco, Parede (ESC) e o atalho do papel de parede.
- **Bíblia:** grade de livros coloridos por categoria, capítulos e versículos.
- **Harpa Cristã:** grade numerada com os 640 hinos, abas por centena, Favoritos e Recentes. Duplo clique projeta.

## Projeção automática (diferencial)
Avança os slides sozinho em hinos da Harpa, louvores (próprios ou da internet) e na leitura da Bíblia. Botão **Automático** na coluna esquerda, ou a tecla **A** (pausa/continua). **+ / −** deixam mais rápido/mais lento o item atual (o ritmo da Bíblia e o dos louvores são separados). **ESC** para tudo e mostra o papel de parede.

**Como o tempo é calculado (modo por tempo)**
- **Bíblia:** palavras ÷ palavras por minuto (padrão 160), mais pausa nas vírgulas/pontos e **0,4 s de pausa no fim de cada versículo**.
- **Canto:** sílabas ÷ sílabas por segundo (padrão 2,2), mais 0,7 s de respiro entre as linhas e **3,5 s de pausa no fim de cada estrofe/coro**.
- As duas pausas de fim de slide (e a velocidade de leitura/canto) podem ser ajustadas em **Configurações → Projeção automática**.
- Cada slide mostra na lista a estimativa (ex.: "19 s") e o cabeçalho mostra o total.
- **Aprende o seu ritmo:** quando você avança um slide no ritmo do culto, o app ajusta as estimativas (por tipo e também por hino), de forma conservadora. Folhear slides, pausas longas e cliques rápidos são ignorados.
- A contagem congela com tela preta/branca. Ao fim do louvor volta ao papel de parede (configurável); na Bíblia para no último versículo do capítulo.

**Modo voz (experimental, ícone do microfone)**
Ouve o microfone e troca o slide quando as últimas palavras do slide são faladas (tolera erros de reconhecimento e detecta quando o leitor pula versículos). Precisa de Chrome/Edge, internet e permissão do microfone; o ideal é abrir pelo GitHub Pages ou `localhost`. Funciona melhor na leitura da Palavra. Cada troca por voz também calibra o modo por tempo.

Todos os ajustes ficam em **Configurações → Projeção automática**.

## Recursos
- **Bíblia:** ACF, AA (Almeida Revisada) e NVI, baixadas do jsDelivr (repositório `thiagobodruk/biblia`) e guardadas em cache para uso offline. Referência rápida (`jo 3:16`, `1co 13:4-7`), busca por palavra, comparação de 2 versões, Shift+clique para intervalo.
- **Harpa Cristã:** os 640 hinos já vêm em `dados/harpa.js` (dados de github.com/DanielLiberato/Harpa-Crista-JSON-640-Hinos-Completa). Busca por número/título, estrofes + coro, favoritos e recentes. Para trocar a base, use **Importar harpa.json** (formato em `dados/harpa-modelo.json`).
- **Louvores:** criar/editar/duplicar/excluir, `[CORO]`, exportar/importar JSON.
- **Internet:** busca de letras pela API gratuita Lyrics.ovh (sem chave).
- **Papel de parede (tela de espera):** a logo da igreja (imagem ou vídeo, ajustar/preencher, cor de fundo). Aparece em tela cheia ao apertar **ESC**.
- **Fundo dos textos:** galeria, upload, URL, escurecer e desfoque, atrás das letras.
- **ESC:** sai do hino/versículo e mostra o papel de parede (no painel ou na projeção).

Tudo fica salvo no navegador (localStorage/IndexedDB), sem servidor.
