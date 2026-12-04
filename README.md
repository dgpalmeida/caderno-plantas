# Caderno de Plantas

Aplicativo web simples (self-hosted) para catalogar e acompanhar suas plantas, pensado para CasaOS / ZimaOS.

## Funcionalidades

- **Ficha da planta**: foto, nome popular e científico, família, categoria, situação, dificuldade, data e origem da aquisição, preço, tamanho na chegada, local, ambiente, luz, umidade, temperatura, toxicidade para pets, substrato, vaso, floração, propagação e observações.
- **Cuidados**: intervalos de rega e poda com cálculo da próxima data; botões rápidos "Reguei / Adubei / Podei".
- **Planos de adubação**: vários por planta (adubo, dose, ciclo em dias, meses ativos). Ex.: NPK a cada 30 dias o ano todo + Bokashi a cada 60 dias só de setembro a março.
- **Lembretes no Telegram e/ou Discord**: mensagem diária no horário escolhido com adubações (e opcionalmente regas e podas) do dia ou atrasadas.
- **Histórico**: linha do tempo com rega, adubação, poda, replantio, tratamento, floração, propagação, mudança de local, fotos de acompanhamento etc., com produto, dose, observações e foto.
- **Problemas e soluções**: pragas, doenças e outros problemas com sintomas, diagnóstico, solução aplicada, resultado e status.
- **Registro de morte**: data, causa provável e aprendizado; a planta vai para o "Memorial".
- **Lista de desejos**: plantas que você quer, com prioridade, preço estimado, onde comprar, link e requisitos de cuidado. O botão "Adquiri" transforma o desejo em planta, já preenchida.
- **Painel "Para hoje"** e **backup em JSON**.
- Tema claro/escuro automático, funciona no celular.

## Instalação no CasaOS / ZimaOS

1. App Store → **Instalar aplicativo personalizado** → **Importar**.
2. Cole o conteúdo de [`casaos-compose.yaml`](casaos-compose.yaml) e clique em **Instalar**.
3. Acesse `http://IP-DO-SERVIDOR:8095`.

Os dados (banco SQLite e fotos) ficam em `/DATA/AppData/caderno-plantas`.

## Lembretes

Em **Ajustes** no app:

- **Telegram**: crie um bot com o @BotFather (`/newbot`), mande uma mensagem para ele e pegue o `chat.id` em `https://api.telegram.org/bot<TOKEN>/getUpdates`.
- **Discord**: Configurações do canal → Integrações → Webhooks → Novo webhook → Copiar URL.

Use "Enviar teste" para conferir. O horário segue o fuso `TZ` (padrão `America/Sao_Paulo`).

## Docker manual

```bash
docker run -d --name caderno-plantas -p 8095:8080 \
  -v /caminho/dados:/data -e TZ=America/Sao_Paulo \
  ghcr.io/dgpalmeida/caderno-plantas:latest
```

A imagem (amd64 e arm64) é gerada pelo GitHub Actions a cada push na `main`.
