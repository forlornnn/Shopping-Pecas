# Shopping Peças — Integração API Universal, Engenharia de Catálogo e Storefront

Repositório de automação de dados, sincronização de estoque via API e evolução da loja **Shopping Peças** (Wake Commerce).

## Objetivo Atual (Foco Operacional)

Com a operação comercial priorizando os marketplaces neste momento (sem campanhas ativas de tráfego pago na loja própria), o foco principal do projeto está em **estabilizar a operação de dados e integrar a API da distribuidora Universal Automotive (APK)** diretamente sobre a estrutura atual em produção na Wake Commerce.

A reformulação visual completa do front-end permanece concluída e isolada na branch inativa `homologacao` da Wake, pronta para ativação futura sem retrabalho quando a loja própria passar a receber mídia paga.


## Arquitetura do Ecossistema

```text
[ API Universal Automotive ]     [ Middleware Node.js (scripts/) ]     [ Destino: Wake / Bling ]
  • ~34.936 SKUs consultados  -->  • Respeita Rate Limit (60 req/min) -->  • Atualiza apenas saldo
  • Somente leitura (GET)          • Ignora preços e títulos brutos        • Preserva preços/kits
  • Filial / CD oficial            • Buffer de segurança (< 3 => 0)        • Envia somente Diff
                                   • Cálculo proporcional de Kits
