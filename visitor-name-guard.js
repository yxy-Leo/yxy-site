(function () {
  'use strict';

  var reservedMessage = '请不要使用站长的名字或别名作为称呼，换一个属于你自己的名字吧。';

  function canonicalize(value) {
    var text = String(value == null ? '' : value);
    try {
      text = text.normalize('NFKC');
    } catch (error) {
      // 旧浏览器没有 normalize，仍然按小写规则检查。
    }
    return text.toLowerCase();
  }

  function isReserved(value) {
    var normalized = canonicalize(value);
    if (!normalized) return false;

    // 中文姓名即使夹在更长的称呼里也拦截。
    if (/[杨楊]新宇/.test(normalized.replace(/\s+/g, ''))) return true;

    var compact = normalized.replace(/[^a-z0-9]+/g, '');
    if (!compact) return false;

    // yxy / Anderson / Yang Xinyu 以及它们的各种连写、夹写形式。
    if (compact.indexOf('yxy') >= 0) return true;
    if (compact.indexOf('anderson') >= 0) return true;
    if (compact.indexOf('yangxinyu') >= 0) return true;
    if (compact.indexOf('xinyuyang') >= 0) return true;

    // Leo 只按完整词或常见变体拦截，避免误伤 Leon、Leonie 等名字。
    if (/(^|[^a-z0-9])leo([^a-z0-9]|$)/.test(normalized)) return true;
    if (/^(leo)+[0-9]*$/.test(compact)) return true;

    return false;
  }

  window.YXYVisitorName = {
    isReserved: isReserved,
    message: reservedMessage
  };
})();
