// The button in the browser's extensions menu opens the settings.
browser.browserAction.onClicked.addListener(function () {
  browser.runtime.openOptionsPage()
})
