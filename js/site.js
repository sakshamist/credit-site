(function () {
  'use strict';

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var toggle = document.getElementById('navToggle');
  var nav = document.getElementById('siteNav');

  function closeNav() {
    if (!nav || !toggle) return;
    nav.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
  }

  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    nav.addEventListener('click', function (event) {
      if (event.target.closest('a')) closeNav();
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') closeNav();
    });
  }

  var progressBar = document.getElementById('scrollProgress');
  var parallaxNodes = document.querySelectorAll('[data-parallax]');
  var timeline = document.getElementById('timeline');
  var timelineFill = document.getElementById('timelineFill');
  var ticking = false;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function updateProgress() {
    if (!progressBar) return;
    var doc = document.documentElement;
    var scrollable = doc.scrollHeight - (window.innerHeight || doc.clientHeight);
    var progress = scrollable > 0 ? window.pageYOffset / scrollable : 0;
    progressBar.style.transform = 'scaleX(' + clamp(progress, 0, 1).toFixed(4) + ')';
  }

  function updateParallax() {
    if (reduceMotion) return;
    var viewportHeight = window.innerHeight || document.documentElement.clientHeight;

    for (var i = 0; i < parallaxNodes.length; i++) {
      var node = parallaxNodes[i];
      var rect = node.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > viewportHeight) continue;

      var speed = parseFloat(node.getAttribute('data-parallax')) || 0;
      var offset = (rect.top + rect.height / 2 - viewportHeight / 2) * speed;
      node.style.setProperty('--parallax', clamp(offset, -28, 28).toFixed(1) + 'px');
    }
  }

  function updateTimeline() {
    if (!timeline || !timelineFill) return;
    var rect = timeline.getBoundingClientRect();
    var viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    var progress = (viewportHeight - rect.top) / (rect.height + viewportHeight * 0.5);
    timelineFill.style.transform = 'scaleX(' + clamp(progress, 0, 1).toFixed(4) + ')';
  }

  function requestScrollUpdate() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(function () {
      updateProgress();
      updateParallax();
      updateTimeline();
      ticking = false;
    });
  }

  window.addEventListener('scroll', requestScrollUpdate, { passive: true });
  window.addEventListener('resize', requestScrollUpdate);

  var reveals = document.querySelectorAll('.reveal');

  function showAll() {
    for (var i = 0; i < reveals.length; i++) {
      reveals[i].classList.add('visible', 'is-animated');
    }
  }

  if (reduceMotion || !('IntersectionObserver' in window)) {
    showAll();
  } else {
    var revealObserver = new IntersectionObserver(function (entries, observer) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('visible', 'is-animated');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

    for (var j = 0; j < reveals.length; j++) {
      revealObserver.observe(reveals[j]);
    }
  }

  var select = document.getElementById('interest_type');
  var choices = document.querySelectorAll('.choice');

  function markChoices(value) {
    for (var i = 0; i < choices.length; i++) {
      var active = choices[i].getAttribute('data-interest') === value;
      choices[i].classList.toggle('active', active);
      choices[i].setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function setInterest(value) {
    if (!select || !value) return;
    select.value = value;
    markChoices(value);
    if (window.SureLMForm && window.SureLMForm.sync) window.SureLMForm.sync();
  }

  var interestTriggers = document.querySelectorAll('[data-interest]');
  for (var k = 0; k < interestTriggers.length; k++) {
    interestTriggers[k].addEventListener('click', function () {
      setInterest(this.getAttribute('data-interest'));
    });
  }

  var modelChips = document.querySelectorAll('.model-chip');

  function markChip(activeChip) {
    for (var i = 0; i < modelChips.length; i++) {
      var active = modelChips[i] === activeChip;
      modelChips[i].classList.toggle('active', active);
      modelChips[i].setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  for (var m = 0; m < modelChips.length; m++) {
    modelChips[m].setAttribute('aria-pressed', 'false');
    modelChips[m].addEventListener('click', function () {
      var alreadyActive = this.classList.contains('active');
      for (var n = 0; n < modelChips.length; n++) {
        modelChips[n].classList.remove('active');
        modelChips[n].setAttribute('aria-pressed', 'false');
      }
      if (!alreadyActive) markChip(this);
    });
  }

  if ('IntersectionObserver' in window) {
    var sections = document.querySelectorAll('main section[id]');
    var navLinks = document.querySelectorAll('.site-nav a[href^="#"]');
    var spyObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        for (var i = 0; i < navLinks.length; i++) {
          var link = navLinks[i];
          var active = link.getAttribute('href') === '#' + entry.target.id;
          link.classList.toggle('active', active);
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });

    for (var p = 0; p < sections.length; p++) {
      spyObserver.observe(sections[p]);
    }
  }

  function init() {
    requestScrollUpdate();
    window.setTimeout(function () {
      if (select) markChoices(select.value);
    }, 0);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
