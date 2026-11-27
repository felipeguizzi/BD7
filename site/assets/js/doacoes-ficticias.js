(function () {
  var box = document.getElementById('ljDoadoresFicticios');
  if (!box) return;
  fetch('/assets/data/banco_ficticio.json')
    .then(function (r) { return r.json(); })
    .then(function (d) {
      var itens = d.doacoes.slice(-5).reverse().map(function (x) {
        return '<li><strong>' + x.doador + '</strong> doou ' + x.valor +
               ' <span>· ' + x.cidade + '/' + x.uf + '</span></li>';
      }).join('');
      box.innerHTML = '<h2>Doações recentes</h2><p class="lj-aviso">Dados fictícios para demonstração</p>' +
                      '<ul>' + itens + '</ul>' +
                      '<p class="lj-total">Total fictício: ' + d.resumo.total +
                      ' · ' + d.resumo.total_doadores + ' doadores</p>';
    })
    .catch(function () {});
})();
