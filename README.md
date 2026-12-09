# Corre de Dois

Transforme um pedido do dia a dia em uma missão. Crie, compartilhe, abra a rota e devolva o resultado. É gratuito, sem conta e sem vínculo com a Rockstar.

## Usar

1. O painel começa vazio. Crie uma missão com um título e o apelido de quem vai receber. Acrescente um lugar no mapa, se necessário.
2. Envie pelo WhatsApp ou copie o link. A pessoa pode abrir o site, aceitar, recusar ou concluir.
3. Quem recebeu compartilha o link da resposta. Abra no mesmo navegador onde criou a missão e confirme a atualização.

Use **Expandir mapa** para abrir o índice por categoria, definir um destino com a mira ou salvar um marcador pessoal (que não inicia rota). Com foco no mapa: setas para mover, +/− para zoom, Enter para destino, M para marcador e R para recentrar. O zoom tem passos fracionários. Na tela expandida, use rolagem no mapa, pinça, os botões ou o controle deslizante. Em **Locais**, dá para buscar pelo nome e cidade e usar o resultado como destino. No GPS, **Enquadrar rota** volta ao trajeto inteiro sem recalcular.

O modo **De carro** segue a geometria das vias. Se um local estiver fora da rua, o ponto de chegada do carro é separado do pino da missão. A rota a pé é opcional. Para navegação com voz e recálculo, abra no Google Maps.

No celular, o aplicativo abre no mapa de borda a borda. O botão **Missões** abre a lista numa folha separada, e **Nova missão** abre o editor.

A criação agora tem duas etapas: **Pedido** e **Destino**. Dá para voltar sem apagar o rascunho aberto, buscar um endereço, marcar no mapa ou criar sem destino. No GPS, as setas de **Prévia das manobras** ou a lista de ruas mostram cada instrução e centralizam o ponto no mapa; não é navegação por voz nem recálculo automático.

Quem recebe um convite com destino abre o mapa em tela cheia. **Ver detalhes da missão** mostra o pedido e deixa a pessoa responder. O GPS só pede localização quando a pessoa toca no botão. Convites sem destino ainda abrem os detalhes.

Os novos links carregam dados compactados no próprio fragmento, sem serviço de encurtamento. Os links antigos continuam funcionando. Trate o link como particular: Base64 não é criptografia. A interface usa português, inglês ou espanhol conforme o navegador; títulos, nomes e endereços de quem criou ficam como foram digitados.

## Executar localmente

```sh
npm ci
npm run build:tiles
npm test
python -m http.server 8080 --directory docs
```

O site é servido da pasta `docs/` pelo GitHub Pages.

## Privacidade e serviços

- Dados e status ficam no navegador. O link de convite carrega o texto da missão e o destino; compartilhe somente com quem você quer convidar. Quem tem o link pode responder. Link de resposta não é autenticação de identidade e não atualiza o remetente automaticamente.
- O GPS só começa quando solicitado e para ao fechar o mapa. Não envia sua posição ao parceiro. O cálculo da rota envia origem e destino ao servidor FOSSGIS/OSRM.
- O mapa expandido permite alternar o relevo ilustrativo dos prédios. Os contornos e as ruas vêm do mapa real; quando a altura não está disponível, o volume é apenas uma indicação visual.
- O canto do mapa mantém © OpenStreetMap visível. Em telas estreitas, abra **ⓘ** para ver a atribuição completa de OpenMapTiles, OpenFreeMap e demais serviços.
- Dados de mapa: OpenStreetMap via OpenFreeMap. Busca ocasional sob demanda: Photon, sem autocomplete. Se o serviço estiver indisponível, marque o ponto diretamente. A busca e o traçado dependem de serviços externos e não têm garantia de disponibilidade. Antes de aumentar o uso, configure instâncias próprias ou fornecedores com capacidade adequada.

Código sob [licença MIT](LICENSE); dados e bibliotecas têm licenças próprias. Layout e símbolos originais, sem recursos do GTA.
