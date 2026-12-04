'use strict';
async function openPoolPage() {
  while (await runGame(billiards3d)) { /* После партии снова показываем выбор соперника. */ }
  location.assign('index.html');
}
openPoolPage();
