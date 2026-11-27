# Clone local — Lar Estrela do Mar (dados fictícios)

Espelho estático de `https://doar.larjoanadarc.org/`, pronto para rodar em `localhost`.
Todos os dados retirados do site/banco original foram substituídos por equivalentes
fictícios, mantendo o mesmo formato (CNPJ, e-mail, telefone, endereço, chave Pix,
perfis dos gateways, slugs, números da campanha e registros de doadores).

## Como abrir

Deploy público: **https://lar-estrela-do-mar.netlify.app/** (publicado a cada push em `main`).

1. Dê duplo clique em **`iniciar_localhost.bat`**.
2. Acesse o endereço mostrado no terminal (normalmente **http://127.0.0.1:8080/**). Se a porta 8080 estiver ocupada por outro programa, o servidor escolhe automaticamente a próxima porta livre e a exibe.
3. Para encerrar, pressione **Ctrl+C** na janela do terminal.

Se preferir rodar manualmente:

```powershell
$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
python "C:\Users\felip\OneDrive\Documents\Projeto Padrão\serve.py"
```

## O que está incluído

- Páginas: inicial, `/politica-de-doacao/`, `/politica-de-privacidade/`, `/termos-de-uso/` e a variante `?doar=mensal`.
- Todas as imagens `.webp` do WordPress (`/_ext/.../uploads/2026/07/`): logo, carimbo de CNPJ, fotos das galerias e poster do vídeo.
- Galerias dinâmicas restauradas no HTML: 4 fotos da fundadora em “Quem é a Estrela” e 8 fotos em “A realidade do abrigo”, com setas e bolinhas funcionando sem o runtime do Next.js.
- Blocos com animação de entrada (`reveal`) forçados visíveis: história completa, custos mensais, dívidas a pagar, três passos, fotos do abrigo e demais seções aparecem sem depender de hidratação.
- CSS, JS, fontes `.woff2`/`.ttf` e chunks do Next.js (`/_next/static/`).
- Scripts legados (`/legacy/...`) que implementam menu, modal de doação e Pix.
- Vídeo principal convertido de HLS para MP4: `site/assets/video/hero.mp4` (61,8 s, ~16 MB).
- O player externo VTurb/ConverteAI foi substituído por um `<video>` nativo com o mesmo poster, para funcionar sem internet.
- Dados fictícios: 12 doadores e 20 doações em `site/assets/data/banco_ficticio.json` (e `.csv`), exibidos num widget “Doações recentes” ao fim das páginas. Arquivos/pastas com nomes reais também foram renomeados (por exemplo `Joana-1.webp` → `Estrela-1.webp`).

A homepage é gerada a partir do **DOM já renderizado** do site original (`captured_home.html`). Isso preserva galerias e conteúdo dinâmico sem depender da hidratação do Next.js, que quebrava quando as URLs eram reescritas. O DOM capturado permanece com as URLs originais; a ficcionalização é aplicada depois, no HTML final gerado em `site/`.

## Arquivos do projeto

| Arquivo | Função |
|---|---|
| `site/` | Site espelhado (é o que o servidor publica) |
| `serve.py` | Servidor HTTP local com MIME types corretos |
| `iniciar_localhost.bat` | Atalho de inicialização |
| `mirror.py` | Crawler que baixa páginas/assets e converte o vídeo |
| `captured_home.html` | DOM renderizado da homepage (usado pelo `freeze.py`) |
| `raw_map.json` | Mapa de URLs originais → caminhos locais |
| `freeze.py` | Gera o HTML estático final (remove runtime/analytics, força `reveal` visível e restaura as galerias) |
| `fictionalize.py` | Troca dados reais por fictícios, renomeia assets e cria o banco falso |
| `banco_ficticio.json` | Cópia do banco fictício na raiz do projeto |
| `verify.py` | Valida links, mídia e garante que nenhum dado real sobrou no site |
| `manifest.json` | Relatório com contagens, páginas e erros do crawl |
| `netlify.toml` | Configuração de deploy estático no Netlify (publica `site/`) |
| `.env.example` | Modelo da variável `META_ACCESS_TOKEN` (valor real não versionado) |

## Netlify e Meta Pixel

O `netlify.toml` publica a pasta `site/` sem build. O Meta Pixel (`978982984961352`) é injetado em todas as páginas pelo `freeze.py`, incluindo as páginas legais e o fallback `<noscript>`.

O token de acesso da Meta não é gravado no repositório. Ele está configurado no Netlify em **Site settings → Environment variables** como `META_ACCESS_TOKEN`, do tipo secreto (o formato está em `.env.example`).

## Refazer o espelho

```powershell
python "C:\Users\felip\OneDrive\Documents\Projeto Padrão\mirror.py"
python "C:\Users\felip\OneDrive\Documents\Projeto Padrão\freeze.py"
python "C:\Users\felip\OneDrive\Documents\Projeto Padrão\fictionalize.py"
python "C:\Users\felip\OneDrive\Documents\Projeto Padrão\verify.py"
```

O `mirror.py` apaga e recria a pasta `site/`. O `captured_home.html` fica fora dela e é preservado. Para recapturar a homepage com alterações recentes do site original, salve novamente o DOM renderizado nesse arquivo antes de rodar o `freeze.py`. O `fictionalize.py` deve ser sempre o último a editar `site/`, pois é ele que aplica os valores fictícios e renomeia os assets.

## Observações

- Formulários de doação, Pix gerado dinamicamente, webhooks e scripts de tracking (Google Ads/GTM, Clarity, Cloudflare, Lusapay) são endpoints remotos; no clone ficam inativos. Não processam pagamentos reais.
- Links externos (WhatsApp, Instagram, Facebook e o site mantenedor) agora apontam para domínios/perfis fictícios, no mesmo formato dos originais.
- 3 requisições falharam no espelhamento (`smartplayer.js`, `/_next/` e um webhook da Lusapay) — são endpoints inexistentes/protegidos e não afetam a aparência do site.
- Resultado da última verificação: 123 arquivos, 0 referências locais quebradas, 0 valores reais restantes no site publicado, 0 erros de console, 25 blocos `reveal` visíveis, 12 fotos de galeria carregadas e vídeo local com `readyState=4`.
