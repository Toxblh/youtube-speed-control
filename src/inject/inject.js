;(function () {
  /**
   * Enum string values.
   * @enum {string}
   */
  const RATE_ACTIONS = {
    FASTER: 'faster',
    SLOWER: 'slower',
    RESET: 'reset',
  }

  var state = {
    settings: {
      speed: 1,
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
    },
    // Channel id -> speed (x100), kept on this computer (storage.local).
    channelSpeeds: {},
  }

  browser.storage.sync.get(state.settings).then(function (storage) {
    state.settings.speed = Number(storage.speed) * 100
    state.settings.speedStep = Number(storage.speedStep) * 100
    state.settings.slowerKeyCode = storage.slowerKeyCode
    state.settings.fasterKeyCode = storage.fasterKeyCode
    state.settings.resetKeyCode = storage.resetKeyCode
    state.settings.displayOption = storage.displayOption
    state.settings.allowMouseWheel = Boolean(storage.allowMouseWheel)
    state.settings.mouseInvert = Boolean(storage.mouseInvert)
    state.settings.rememberSpeed = Boolean(storage.rememberSpeed)
    state.settings.channelSpeed = Boolean(storage.channelSpeed)
    state.settings.pitchFollowsSlow = Boolean(storage.pitchFollowsSlow)
    // A touch screen (a phone, a tablet) has no hover: the panel stays shown, with bigger buttons (data-touch).
    state.touch = window.matchMedia('(pointer: coarse)').matches
    if (state.touch && state.settings.displayOption == 'FadeInFadeOut') {
      state.settings.displayOption = 'Always'
    }
    state.keys = {
      faster: keySet(state.settings.fasterKeyCode),
      slower: keySet(state.settings.slowerKeyCode),
      reset: keySet(state.settings.resetKeyCode),
    }
    return state.settings.channelSpeed ? browser.storage.local.get({ channelSpeeds: {} }) : null
  }).then(function (local) {
    if (local) state.channelSpeeds = local.channelSpeeds
    if (document.readyState === 'complete') {
      refreshFn()
    } else {
      window.addEventListener('load', refreshFn, { once: true })
    }
  })

  // The channel of the video a player plays, from YouTube's own player (its page object, which Firefox lets a
  // content script reach through wrappedJSObject); null when it is not a YouTube player or has no video yet.
  function channelOf(video) {
    try {
      var player = video.closest('.html5-video-player')
      var page = player && player.wrappedJSObject
      var response = page && typeof page.getPlayerResponse === 'function' && page.getPlayerResponse()
      return (response && response.videoDetails && response.videoDetails.channelId) || null
    } catch (e) {
      return null
    }
  }

  // A video of another channel starts: its speed, if one was set for it, or 1x.
  function useChannelSpeed(video) {
    var channel = channelOf(video)
    if (!channel || channel === state.channel) return
    state.channel = channel
    var saved = state.channelSpeeds[channel]
    if (saved) {
      setStateSpeed(saved)
    } else if (!state.settings.rememberSpeed) {
      setStateSpeed(100)
    }
  }

  // Below 1x the browser keeps the voice's pitch by stretching the sound, which sounds metallic at low speeds; with
  // the setting on, the pitch goes down with the speed instead, as on a tape.
  function setPitch(video) {
    video.preservesPitch = !(state.settings.pitchFollowsSlow && video.playbackRate < 1)
  }

  // '107,187,61' -> { 107: true, 187: true, 61: true }: a key press is one lookup.
  function keySet(codes) {
    var set = {}
    String(codes).split(',').forEach(function (code) {
      if (code) set[code.trim()] = true
    })
    return set
  }

  function getStateSpeed() {
    return isNaN(Number(state.settings.speed)) ? 100 : Number(state.settings.speed)
  }

  function getStateStepSpeed() {
    return isNaN(Number(state.settings.speedStep)) ? 25 : Number(state.settings.speedStep)
  }

  function getPlaybackReadySpeed() {
    return getStateSpeed() / 100
  }

  function setStateSpeed(value) {
    state.settings.speed = Number(value)
  }

  function refreshFn() {
    if (document.readyState === 'complete') {
      state.videoController = function (videoElem) {
        this.video = videoElem
        videoElem._ysc = this
        if (!state.settings.rememberSpeed) {
          setStateSpeed(100)
        }
        // A video already playing when the page loaded has had its play event.
        if (state.settings.channelSpeed) useChannelSpeed(videoElem)

        this.initializeControls()

        // Loading the next video puts the rate back to 1x without a ratechange: the pitch is set here too.
        videoElem.addEventListener('play', function () {
          videoElem.playbackRate = getPlaybackReadySpeed()
          setPitch(videoElem)
        })

        videoElem.addEventListener(
          'ratechange',
          function () {
            if (videoElem.readyState === 0) {
              return
            }
            setPitch(videoElem)
            var currentSpeed = this.getVideoSpeed()
            setStateSpeed(currentSpeed)
            this.speedIndicator.textContent = (currentSpeed / 100).toFixed(2)
            browser.storage.sync.set({ speed: currentSpeed / 100 })
          }.bind(this)
        )

        videoElem.playbackRate = getPlaybackReadySpeed()
      }

      state.videoController.prototype.getVideoSpeed = function () {
        return Number(String((this.video.playbackRate).toFixed(2)).replace('.','')) // trick how to parse like 1.12 to 112 without any phantom 0.(0)1
      }

      state.videoController.prototype.remove = function () {
        this.parentElement.removeChild(this)
      }

      state.videoController.prototype.initializeControls = function () {
        var docFragment = document.createDocumentFragment()

        var box = document.createElement('div')
        box.setAttribute('id', 'PlayBackRatePanel')
        box.className = 'PlayBackRatePanel'
        box.dataset.mode = state.settings.displayOption
        if (state.touch) box.dataset.touch = ''

        var btnRateView = document.createElement('button')
        btnRateView.setAttribute('id', 'PlayBackRate')
        btnRateView.className = 'ysc-btn'

        var btnDecreaseSpeed = document.createElement('button')
        btnDecreaseSpeed.setAttribute('id', 'SpeedDown')
        btnDecreaseSpeed.className = 'ysc-btn ysc-btn-left'
        btnDecreaseSpeed.textContent = '<<'

        var btnIncreaseSpeed = document.createElement('button')
        btnIncreaseSpeed.setAttribute('id', 'SpeedUp')
        btnIncreaseSpeed.className = 'ysc-btn ysc-btn-right'
        btnIncreaseSpeed.textContent = '>>'

        if (state.settings.displayOption == 'None') {
          box.style.display = 'none'
          btnIncreaseSpeed.style.display = 'none'
          btnDecreaseSpeed.style.display = 'none'
          btnRateView.style.border = 'none'
          btnRateView.style.background = 'transparent'
        } else if (state.settings.displayOption == 'Always') {
          box.style.display = 'inline'
        } else if (state.settings.displayOption == 'Simple') {
          box.style.display = 'inline'
          btnIncreaseSpeed.style.display = 'none'
          btnDecreaseSpeed.style.display = 'none'
          btnRateView.style.border = 'none'
          btnRateView.style.background = 'transparent'
        } else if (state.settings.displayOption == 'FadeInFadeOut') {
          box.style.display = 'none'
        } else {
          box.style.display = 'inline'
        }

        box.appendChild(btnIncreaseSpeed)
        box.appendChild(btnRateView)
        box.appendChild(btnDecreaseSpeed)
        docFragment.appendChild(box)

        var parent = this.video.parentElement
        var container = parent && parent.parentElement
        if (container) {
          container.insertBefore(docFragment, parent)
          container.addEventListener('mouseover', handleMouseIn)
          container.addEventListener('mouseout', handleMouseOut)
        }
        this.panel = box

        var currentSpeed =  getStateSpeed() / 100

        btnRateView.textContent = currentSpeed.toFixed(2)
        this.speedIndicator = btnRateView

        box.addEventListener(
          'click',
          function (value) {
            if (value.target === btnDecreaseSpeed) {
              changeRate(RATE_ACTIONS.SLOWER)
            } else if (value.target === btnIncreaseSpeed) {
              changeRate(RATE_ACTIONS.FASTER)
            } else if (value.target === btnRateView) {
              changeRate(RATE_ACTIONS.RESET)
            }
            value.preventDefault()
            value.stopPropagation()
          },
          true
        )

        box.addEventListener(
          'dblclick',
          function (value) {
            value.preventDefault()
            value.stopPropagation()
          },
          true
        )
      }

      function handleMouseIn() {
        var box = document.getElementById('PlayBackRatePanel')
        if (box && state.settings.displayOption == 'FadeInFadeOut') {
          box.style.display = 'inline'
        }
      }

      function handleMouseOut() {
        var box = document.getElementById('PlayBackRatePanel')
        if (
          box &&
          state.settings.displayOption == 'FadeInFadeOut' &&
          box.className != 'PlayBackRatePanelFullScreen'
        ) {
          box.style.display = 'none'
        }
      }

      function changeVideoSpeed(videoElem, speed) {
        videoElem.playbackRate = speed / 100
        setPitch(videoElem)
      }

      /**
       *
       * @param {RATE_ACTIONS} action
       */
      function changeRate(action) {
        var newSpeed

        if (action === RATE_ACTIONS.FASTER) {
          newSpeed = Math.min(getStateSpeed() + getStateStepSpeed(), 1600)
        }
        if (action === RATE_ACTIONS.SLOWER) {
          newSpeed = Math.max(getStateSpeed() - getStateStepSpeed(), 0)
        }
        if (action === RATE_ACTIONS.RESET) {
          if (getStateSpeed() === 100) {
            // Nothing to go back to yet: reset at 1x the first time.
            if (state.resetedSpeed === undefined) return
            newSpeed = state.resetedSpeed
          } else {
            state.resetedSpeed = getStateSpeed()
            newSpeed = 100
          }
        }

        // Kept at once, so quick presses add up even before a video reports its new rate.
        setStateSpeed(newSpeed)
        if (state.settings.channelSpeed && state.channel) {
          if (newSpeed === 100) {
            delete state.channelSpeeds[state.channel]
          } else {
            state.channelSpeeds[state.channel] = newSpeed
          }
          browser.storage.local.set({ channelSpeeds: state.channelSpeeds })
        }

        var videoElems = document.getElementsByTagName('video')

        for (let videoElem of videoElems) {
          if (!videoElem.classList.contains('vc-cancelled')) {
            changeVideoSpeed(videoElem, newSpeed)
          }
        }

        var box = document.getElementById('PlayBackRatePanel')
        if (!box) return
        // Shown for a moment, also while it is hidden with YouTube's controls (inject.css, data-flash).
        if (box.style.display === 'none') {
          box.style.display = 'inline'
          state.flashHides = true
        }
        box.dataset.flash = ''
        clearTimeout(state.flashTimer)
        state.flashTimer = setTimeout(function () {
          delete box.dataset.flash
          if (state.flashHides) {
            box.style.display = 'none'
            state.flashHides = false
          }
        }, 600)
      }

      function handleWheel(e) {
        if (e.shiftKey) {
          if ('deltaY' in e) {
            rolled = e.deltaY
            if (state.settings.mouseInvert) {
              if (rolled > 0) changeRate(RATE_ACTIONS.FASTER)
              else if (rolled < 0) changeRate(RATE_ACTIONS.SLOWER)
            } else {
              if (rolled > 0) changeRate(RATE_ACTIONS.SLOWER)
              else if (rolled < 0) changeRate(RATE_ACTIONS.FASTER)
            }
          }
        }
      }

      // A video's loadstart and play do not bubble, but the document hears them in the capture phase: a video
      // gets its controls when it starts, whenever it was added (YouTube navigates without page loads), and one
      // whose panel YouTube took away gets a new one.
      function handleMediaStart(e) {
        var video = e.target
        if (video.nodeName !== 'VIDEO') return
        // Before the video's own play listener sets the rate.
        if (e.type === 'play' && state.settings.channelSpeed) useChannelSpeed(video)
        if (!video._ysc) {
          new state.videoController(video)
        } else if (!video._ysc.panel.isConnected) {
          video._ysc.initializeControls()
        }
      }

      function handleKeyDown(e) {
        // Ctrl/Cmd/Alt with + or - is the browser's zoom and other shortcuts: not ours.
        if (e.ctrlKey || e.metaKey || e.altKey) return
        var active = document.activeElement
        if (
          active &&
          (active.isContentEditable ||
            active.nodeName === 'INPUT' ||
            active.nodeName === 'TEXTAREA' ||
            active.nodeName === 'SELECT')
        ) {
          return
        }

        var keyPressed = e.which
        var action
        if (state.keys.faster[keyPressed]) {
          action = RATE_ACTIONS.FASTER
        } else if (state.keys.slower[keyPressed]) {
          action = RATE_ACTIONS.SLOWER
        } else if (state.keys.reset[keyPressed]) {
          action = RATE_ACTIONS.RESET
        } else {
          return
        }

        changeRate(action)
        // The page would act on the key too (YouTube's + and - resize the captions).
        e.preventDefault()
        e.stopPropagation()
      }

      function onFullscreen() {
        var box = document.getElementById('PlayBackRatePanel')
        if (!box) return
        if (document.fullscreenElement !== null) {
          box.className = 'PlayBackRatePanelFullScreen'
        } else {
          box.className = 'PlayBackRatePanel'
        }
      }

      if (state.settings.allowMouseWheel) {
        document.addEventListener('wheel', handleWheel, false)
      }

      document.addEventListener('keydown', handleKeyDown, true)
      document.addEventListener('loadstart', handleMediaStart, true)
      document.addEventListener('play', handleMediaStart, true)
      document.addEventListener('webkitfullscreenchange', onFullscreen, false)
      document.addEventListener('mozfullscreenchange', onFullscreen, false)
      document.addEventListener('fullscreenchange', onFullscreen, false)

      var videoElements = document.getElementsByTagName('video')
      for (let videoElement of videoElements) {
        if (!videoElement._ysc) new state.videoController(videoElement)
      }
    }
  }
})()
