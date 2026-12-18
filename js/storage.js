(function () {
  'use strict';

  var KEY = 'surelm-interest-data';
  var FIELDS = ['fullname', 'email', 'phone', 'organization', 'interest_type', 'linkedin', 'message'];

  function load() {
    try {
      var raw = window.localStorage.getItem(KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      var data = {};
      FIELDS.forEach(function (field) {
        if (typeof parsed[field] === 'string') data[field] = parsed[field];
      });
      return data;
    } catch (error) {
      return null;
    }
  }

  function save(data) {
    try {
      var clean = {};
      FIELDS.forEach(function (field) {
        if (typeof data[field] === 'string') clean[field] = data[field];
      });
      window.localStorage.setItem(KEY, JSON.stringify(clean));
    } catch (error) {
      return;
    }
  }

  function clear() {
    try {
      window.localStorage.removeItem(KEY);
    } catch (error) {
      return;
    }
  }

  window.SureLMStorage = { load: load, save: save, clear: clear };
})();
