/*
 * 节点网速测试（Loon generic 脚本）
 * 长按节点运行：通过 Cloudflare 测速服务测试该节点的下行速率、上行速率与延迟。
 * 参考：@wuhu_zzz 等 network-speed（整点花里胡哨）
 * argument 可选参数：mb=下行测试流量 MB（默认 5，最大 25）
 */

var params = (typeof $environment !== "undefined" && $environment.params) || {};
var nodeName = params.node || params.policyGroup || "";
var nodeLabel = (params.nodeInfo && params.nodeInfo.name) || nodeName;

var mb = 5;
if (typeof $argument === "string") {
  var m = $argument.match(/mb=([\d.]+)/);
  if (m) mb = Math.min(25, Math.max(1, parseFloat(m[1]) || 5));
}

function esc(s) { return String(s == null ? "" : s); }

function req(url, timeout) {
  var r = { url: url, timeout: timeout || 30000 };
  if (nodeName) r.node = nodeName;
  return r;
}

function get(url, timeout) {
  return new Promise(function (resolve) {
    $httpClient.get(req(url, timeout), function (error, response, data) {
      resolve({ error: error, data: data });
    });
  });
}

function post(url, body, timeout) {
  return new Promise(function (resolve) {
    var r = req(url, timeout);
    r.body = body;
    $httpClient.post(r, function (error, response, data) {
      resolve({ error: error, data: data });
    });
  });
}

function median(arr) {
  var a = arr.slice().sort(function (x, y) { return x - y; });
  return a.length ? a[Math.floor(a.length / 2)] : null;
}

(async function () {
  var lines = [];

  // 延迟：3 次小请求取中位数
  var pings = [];
  for (var i = 0; i < 3; i++) {
    var t0 = Date.now();
    var p = await get("https://speed.cloudflare.com/__down?bytes=1", 10000);
    if (!p.error) pings.push(Date.now() - t0);
  }
  var ping = median(pings);

  // 下行
  var bytes = Math.round(mb * 1024 * 1024);
  var d0 = Date.now();
  var down = await get("https://speed.cloudflare.com/__down?bytes=" + bytes, 60000);
  var dSec = (Date.now() - d0) / 1000;
  var downMbps = (!down.error && dSec > 0) ? (mb * 8 / dSec) : null;

  // 上行 1MB
  var upBody = new Array(1024 * 1024 + 1).join("x");
  var u0 = Date.now();
  var up = await post("https://speed.cloudflare.com/__up", upBody, 60000);
  var uSec = (Date.now() - u0) / 1000;
  var upMbps = (!up.error && uSec > 0) ? (8 / uSec) : null;

  lines.push("------------------------------");
  lines.push("下行速率 : " + (downMbps !== null
    ? Math.round(downMbps) + " Mbps [" + (downMbps / 8).toFixed(1) + " MB/s]"
    : "测试失败"));
  lines.push("上行速率 : " + (upMbps !== null
    ? Math.round(upMbps) + " Mbps [" + (upMbps / 8).toFixed(1) + " MB/s]"
    : "测试失败"));
  lines.push("网络延迟 : " + (ping !== null ? ping + " ms" : "测试失败"));
  lines.push("下行用时 : " + dSec.toFixed(2) + " s（" + mb + " MB）");
  lines.push("测试时间 : " + new Date().toTimeString().split(" ")[0]);
  lines.push("------------------------------");
  if (nodeLabel) lines.push("节点 ➟ " + esc(nodeLabel));

  var text = lines.join("\n");
  console.log("节点网速测试\n" + text);
  var html = text.split("\n").map(function (l) {
    if (/^-+$/.test(l)) return l;
    var i = l.indexOf(" : ");
    if (i > 0) return "</br><b>" + l.slice(0, i) + " : </b>" + l.slice(i + 3) + "</br>";
    return "</br>" + l + "</br>";
  }).join("");
  html = '<p style="text-align: center; font-family: -apple-system; font-size: large; font-weight: thin">' + html + '</p>';
  $done({ title: "节点网速测试", htmlMessage: html });
})();
