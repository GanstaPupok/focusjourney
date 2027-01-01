# FocusJourney 0.5.1 · Краткая инструкция

## Установка из npm

С Node.js 20+ в папке Node-проекта выполните:

```sh
npm install focusjourney
npx playwright install chromium --only-shell
npx --no-install focusjourney --version
npx --no-install focusjourney init
npx --no-install focusjourney validate focusjourney/journeys.json
npx --no-install focusjourney focusjourney/journeys.json
```

Откройте `focusjourney-report/report.html`. Для зависимости разработки можно
использовать `npm install --save-dev focusjourney`. [Страница npm](https://www.npmjs.com/package/focusjourney).

## Запуск тестов из исходников

Из корня распакованных исходников с Node.js 20+ выполните

```sh
npm ci
npx playwright install chromium --only-shell
npm test
npm run demo:pass
npm run demo
```

Если установлен совместимый Chromium, можно пропустить установку браузера
и задать переменную окружения CHROME с путём к исполняемому файлу.

Первое демо проверяет исправленную страницу и возвращает 0. Второе
возвращает 1 по замыслу. Откройте `demo-output/report.html`. Три сценария
проходят, ещё три показывают выход фокуса за пределы окна, невидимое поле и
потерю фокуса при закрытии. Данные также есть в `demo-output/report.json`.

Скопируйте `examples/pass.json` рядом с оригиналом, измените адрес и селекторы.
Запустите `node src/cli.js examples/pass.json --out results`, подставив свой файл.
Путь к HTML отсчитывается от JSON. Для каждого шага укажите клавишу и
ожидаемый CSS-селектор фокуса. Один только press не проверяет результат.
Код 1 означает FAIL или REVIEW, код 2 — ошибку запуска или конфигурации.

Используйте только доверенные тестовые страницы и вымышленные данные.
Локальный режим не изолирует компьютер. Enter может отправить форму.
PASS относится лишь к заданным шагам. Для проверки доступности нужны также
ручные проверки. См. [методику](QA.md) и [меры предосторожности](../SECURITY.md).

После установки пакета запустите `npx --no-install focusjourney init` в новом каталоге проекта.
Команда создаёт новую папку focusjourney с диалогом, меню, формой и схемой.
Проверьте файл командой `npx --no-install focusjourney validate focusjourney/journeys.json`.
Затем уберите слово validate и повторите запуск. Откройте
focusjourney-report/report.html. [Подключение к Playwright и CI](start.md).

Для записи после init выполните
`npx --no-install focusjourney record focusjourney/dialog.html --out focusjourney/draft.json`.
Проверьте тестовую страницу, подтвердите TRUST, укажите open close и вводите
Tab, Enter, Escape, review по одной команде в строке. После проверки шагов
введите SAVE. Добавьте в сценарий поле `"url": "./dialog.html"` вручную
и запустите `npx --no-install focusjourney focusjourney/draft.json`.
Используйте только учебные страницы без личных данных. [Ограничения](record.md).

Для других движков выполните `npx playwright install firefox webkit` и
добавьте к команде запуска `--browser firefox` или `--browser webkit`.
Для обычных проверок с бюджетом от 250 мс состояние должно совпадать
на протяжении 100 мс. Поле stableMs меняет это окно, 0 отключает его.
При фокусе во вложенном документе сценарий остановится с REVIEW.
[Совместимость и задержки](browsers.md).

В [проверке двух приложений](APPS.md) описаны локальные запуски TodoMVC
и Markdown Editor. Для подготовленных деревьев из корня проекта выполните
`npm run test:apps -- "$APPS"`. Специально неверные ожидания в тестах
проверяют реакцию инструмента. Дефектов этих приложений мы не подтвердили.
Перед локальной упаковкой выполните `npm run check:pack`.
