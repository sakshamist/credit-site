(function () {
  'use strict';

  var FIELDS = ['fullname', 'email', 'phone', 'organization', 'interest_type', 'linkedin', 'message'];
  var REQUIRED = ['fullname', 'email', 'interest_type', 'message'];
  var formData = {
    fullname: '',
    email: '',
    phone: '',
    organization: '',
    interest_type: '',
    linkedin: '',
    message: ''
  };
  var status = 'idle';

  function $(id) {
    return document.getElementById(id);
  }

  function validateEmail(value) {
    if (!value) return null;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? null : 'Please enter a valid email address';
  }

  function validateURL(value) {
    if (!value) return null;
    try {
      var parsed = new URL(value);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return 'URL must start with http:// or https://';
      }
      return null;
    } catch (error) {
      return 'Please enter a valid URL';
    }
  }

  function validatePhone(value) {
    if (!value) return null;
    return /^[+]?[\d\s\-()]{7,20}$/.test(value) ? null : 'Please enter a valid phone number';
  }

  function setFieldError(field, message) {
    var errorEl = $('error-' + field);
    if (errorEl) errorEl.textContent = message || '';
    var input = $(field);
    if (!input) return;
    input.classList.toggle('input-error', !!message);
  }

  function updateCharCount() {
    var countEl = $('count-message');
    if (countEl) countEl.textContent = (formData.message || '').length + ' characters';
  }

  function renderAll() {
    FIELDS.forEach(function (field) {
      var input = $(field);
      if (input) input.value = formData[field] || '';
    });
    updateCharCount();
  }

  function sync() {
    var select = $('interest_type');
    if (select) formData.interest_type = select.value;
  }

  function handleChange(event) {
    var name = event.target.name;
    if (FIELDS.indexOf(name) === -1) return;
    formData[name] = event.target.value;
    if (name === 'message') updateCharCount();
  }

  function handleBlur(event) {
    var name = event.target.name;
    if (name === 'email') setFieldError('email', validateEmail(event.target.value));
    else if (name === 'phone') setFieldError('phone', validatePhone(event.target.value));
    else if (name === 'linkedin') setFieldError('linkedin', validateURL(event.target.value));
  }

  function validateAll() {
    var errors = {};

    REQUIRED.forEach(function (field) {
      if (!(formData[field] || '').trim()) {
        errors[field] = 'This field is required';
      }
    });

    var emailError = validateEmail(formData.email);
    if (formData.email && emailError) errors.email = emailError;

    var phoneError = validatePhone(formData.phone);
    if (formData.phone && phoneError) errors.phone = phoneError;

    var urlError = validateURL(formData.linkedin);
    if (formData.linkedin && urlError) errors.linkedin = urlError;

    return errors;
  }

  function newSubmissionToken() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    var bytes = new Uint8Array(16);
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      window.crypto.getRandomValues(bytes);
    } else {
      for (var i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    var hex = '';
    for (var j = 0; j < bytes.length; j++) hex += ('0' + bytes[j].toString(16)).slice(-2);
    return hex;
  }

  function isJsonResponse(response) {
    return (response.headers.get('Content-Type') || '').toLowerCase().indexOf('application/json') !== -1;
  }

  function buildPayload(token) {
    var data = new FormData();
    FIELDS.forEach(function (field) {
      data.append(field, formData[field] || '');
    });
    var honeypot = $('website_url');
    data.append('website_url', honeypot ? honeypot.value : '');
    data.append('submit_token', token || '');
    return data;
  }

  function fetchWithTimeout(url, options, timeout) {
    if (typeof AbortController === 'undefined') return fetch(url, options);
    var controller = new AbortController();
    var timer = window.setTimeout(function () {
      controller.abort();
    }, timeout);
    options.signal = controller.signal;
    return fetch(url, options).then(function (response) {
      window.clearTimeout(timer);
      return response;
    }, function (error) {
      window.clearTimeout(timer);
      throw error;
    });
  }

  function isTransportFailure(error) {
    return !!error && (error.name === 'TypeError' || error.name === 'AbortError');
  }

  function submitWithRetry(endpoint, token, onAttempt) {
    var attempt = 0;
    var attempts = 3;
    var backoff = [900, 2500];

    function run() {
      attempt++;
      if (onAttempt) onAttempt(attempt);
      return fetchWithTimeout(endpoint, { method: 'POST', body: buildPayload(token) }, 30000);
    }

    function next() {
      return run().catch(function (error) {
        if (attempt >= attempts || !isTransportFailure(error)) throw error;
        var wait = backoff[attempt - 1] || backoff[backoff.length - 1];
        return new Promise(function (resolve) {
          window.setTimeout(resolve, wait);
        }).then(function () {
          return next();
        });
      });
    }

    return next();
  }

  function showError(message) {
    var errorEl = $('formError');
    if (errorEl) errorEl.textContent = message || '';
  }

  function setStatus(nextStatus, label) {
    status = nextStatus;
    var button = $('submitButton');
    if (!button) return;
    if (status === 'submitting') {
      button.disabled = true;
      button.innerHTML = '<span class="spinner"></span> ' + (label || 'Sending…');
    } else {
      button.disabled = false;
      button.textContent = 'Send note';
    }
  }

  function showSuccess() {
    var form = $('interestForm');
    var panel = $('formSuccess');
    if (form) form.hidden = true;
    if (panel) panel.hidden = false;
  }

  function resetForm() {
    FIELDS.forEach(function (field) {
      formData[field] = '';
      setFieldError(field, '');
    });
    if (window.SureLMStorage) window.SureLMStorage.clear();
    renderAll();
    showError('');
    setStatus('idle');
    var form = $('interestForm');
    var panel = $('formSuccess');
    if (form) form.hidden = false;
    if (panel) panel.hidden = true;
    var first = $('fullname');
    if (first) first.focus();
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (status === 'submitting') return;

    var errors = validateAll();
    FIELDS.forEach(function (field) {
      setFieldError(field, errors[field] || '');
    });

    if (Object.keys(errors).length > 0) {
      showError('Please fix the highlighted fields and try again.');
      return;
    }

    showError('');
    setStatus('submitting');

    var form = $('interestForm');
    var endpoint = form.getAttribute('action');
    var token = newSubmissionToken();

    submitWithRetry(endpoint, token, function (attempt) {
      setStatus('submitting', attempt === 1 ? null : 'Retrying (' + attempt + ' of 3)…');
    })
      .then(function (response) {
        if (!isJsonResponse(response)) throw new Error('non-json');
        return response.json();
      })
      .then(function (result) {
        if (!result || result.success !== true) {
          var message = (result && result.error) || 'We could not send your note right now. Please try again.';
          if (result && result.fields) {
            Object.keys(result.fields).forEach(function (field) {
              setFieldError(field, result.fields[field]);
            });
          }
          throw new Error(message);
        }
        if (window.SureLMStorage) window.SureLMStorage.clear();
        setStatus('success');
        showSuccess();
      })
      .catch(function (error) {
        setStatus('idle');
        var message = 'We could not send your note right now. Please try again.';
        if (error && error.name === 'AbortError') {
          message = 'The request took too long. Your details are still here — please try again.';
        } else if (isTransportFailure(error)) {
          message = 'We could not reach the server after 3 attempts. Your details are still here — please try again.';
        } else if (error && error.message && error.message !== 'non-json') {
          message = error.message;
        }
        showError(message);
      });
  }

  function init() {
    var form = $('interestForm');
    if (!form) return;

    var saved = window.SureLMStorage ? window.SureLMStorage.load() : null;
    if (saved) {
      FIELDS.forEach(function (field) {
        if (typeof saved[field] === 'string') formData[field] = saved[field];
      });
    }

    renderAll();
    form.addEventListener('change', handleChange);
    form.addEventListener('input', handleChange);

    ['email', 'phone', 'linkedin'].forEach(function (field) {
      var input = $(field);
      if (input) input.addEventListener('blur', handleBlur);
    });

    form.addEventListener('focusin', function (event) {
      var field = event.target.closest('.field');
      if (field) field.classList.add('active');
    });

    form.addEventListener('focusout', function (event) {
      var field = event.target.closest('.field');
      if (field) field.classList.remove('active');
    });

    var saveTimer = null;
    function scheduleSave() {
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(function () {
        if (window.SureLMStorage) window.SureLMStorage.save(formData);
      }, 500);
    }
    form.addEventListener('input', scheduleSave);
    form.addEventListener('change', scheduleSave);
    form.addEventListener('submit', handleSubmit);

    var resetButton = $('resetForm');
    if (resetButton) resetButton.addEventListener('click', resetForm);

    window.SureLMForm = { sync: sync };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
