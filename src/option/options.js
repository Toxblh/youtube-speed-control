var defaultStorage = {
  speedStep: 0.25,
  slowerKeyCode: '109,189,173',
  fasterKeyCode: '107,187,61',
  resetKeyCode: '106',
  displayOption: 'FadeInFadeOut',
  allowMouseWheel: true,
  mouseInvert: false,
  rememberSpeed: false,
  channelSpeed: true,
  pitchFollowsSlow: true,
  slowerKeyName: '',
  fasterKeyName: '',
  resetKeyName: '',
}

var KEYS = ['slower', 'faster', 'reset']
var keyNames = {} // keyCode -> name, from keycodedict.json, for keys saved before names were kept

// A key field takes the next key pressed: its code is what the page matches, its name what the field shows. Tab still
// moves on.
function keyCaptureHandler(event) {
  if (event.key === 'Tab') return
  event.preventDefault()
  if (!event.keyCode) {
    event.target.value = 'This key cannot be used, try another'
    return
  }
  event.target.dataset.code = String(event.keyCode)
  event.target.value = event.code.indexOf('Numpad') === 0 ? 'numpad ' + event.key : event.key === ' ' ? 'Space' : event.key
}

function keyPressHandler(event) {
  var kCode = String.fromCharCode(event.keyCode)
  if (!/[\d\.]$/.test(kCode) || !/^\d+(\.\d*)?$/.test(event.target.value + kCode)) {
    event.preventDefault()
    event.stopPropagation()
  }
}

function onSave() {
  var displayValue
  var speedStep = document.getElementById('speedStep').value
  var allowMouseWheel = document.getElementById('allowMouseWheel').checked
  var mouseInvert = document.getElementById('mouseInvert').checked
  var rememberSpeed = document.getElementById('rememberSpeed').checked
  var channelSpeed = document.getElementById('channelSpeed').checked
  var pitchFollowsSlow = document.getElementById('pitchFollowsSlow').checked
  var displayOption = document.getElementsByName('displayOption')

  for (var i = 0, length = displayOption.length; i < length; i++) {
    if (displayOption[i].checked) {
      displayValue = displayOption[i].value
      break
    }
  }

  speedStep = isNaN(speedStep) ? defaultStorage.speedStep : Number(speedStep)

  var settings = {
    speedStep: speedStep,
    displayOption: displayValue,
    mouseInvert: mouseInvert,
    allowMouseWheel: allowMouseWheel,
    rememberSpeed: rememberSpeed,
    channelSpeed: channelSpeed,
    pitchFollowsSlow: pitchFollowsSlow,
  }
  KEYS.forEach(function (k) {
    var input = document.getElementById(k + 'KeyInput')
    if (input.dataset.code) {
      settings[k + 'KeyCode'] = input.dataset.code
      settings[k + 'KeyName'] = input.value
    }
  })

  browser.storage.sync
    .set(settings)
    .then(function () {
      var statusElem = document.getElementById('status')
      statusElem.textContent = 'Options saved'
      setTimeout(function () {
        statusElem.textContent = ''
      }, 1000)
    })
}

function loadFromStorage() {
  browser.storage.sync.get(defaultStorage).then(function (store) {
    document.getElementById('speedStep').value = store.speedStep.toFixed(2)
    KEYS.forEach(function (k) {
      var input = document.getElementById(k + 'KeyInput')
      var code = store[k + 'KeyCode']
      input.dataset.code = code
      input.value = store[k + 'KeyName'] || keyNames[code] || code
    })
    document.getElementById(store.displayOption).checked = true
    document.getElementById('allowMouseWheel').checked = store.allowMouseWheel
    document.getElementById('mouseInvert').checked = store.mouseInvert
    document.getElementById('rememberSpeed').checked = store.rememberSpeed
    document.getElementById('channelSpeed').checked = store.channelSpeed
    document.getElementById('pitchFollowsSlow').checked = store.pitchFollowsSlow
  })
}

function resetStorage() {
  browser.storage.sync.set(defaultStorage).then(function () {
    loadFromStorage()
    var statusElem = document.getElementById('status')
    statusElem.textContent = 'Default options restored'

    setTimeout(function () {
      statusElem.textContent = ''
    }, 1000)
  })
}

function handleDOMContentLoaded() {
  document.getElementById('save').addEventListener('click', onSave)
  document.getElementById('restore').addEventListener('click', resetStorage)
  document.getElementById('speedStep').addEventListener('keypress', keyPressHandler)

  KEYS.forEach(function (k) {
    document.getElementById(k + 'KeyInput').addEventListener('keydown', keyCaptureHandler)
  })

  fetch('keycodedict.json')
    .then((response) => {
      return response.json()
    })
    .then((keyDict) => {
      keyDict.keycodedict.forEach(function (element) {
        keyNames[element.keycode] = element.input
      })
    })
    .catch((err) => {
      console.error(err)
    })
    .then(loadFromStorage)
}

document.addEventListener('DOMContentLoaded', handleDOMContentLoaded)
