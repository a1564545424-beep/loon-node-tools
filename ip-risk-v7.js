/*
 * IP 风险查询（Loon generic 脚本）
 * 长按节点运行：查询该节点出口 IP 的地理位置、ASN、ISP，
 * 以及 Scamalytics 欺诈指数与风险等级。
 * 参考：KOP-XIAO QuantumultX geo_location.js / shuijiao1 Fly server-info.js
 */

var params = (typeof $environment !== "undefined" && $environment.params) || {};
var nodeName = params.node || params.policyGroup || "";

function esc(s) { return String(s == null ? "" : s); }

function flag(cc) {
  if (!cc || cc.length !== 2) return "";
  return String.fromCodePoint.apply(null, cc.toUpperCase().split("").map(function (c) {
    return 127397 + c.charCodeAt(0);
  }));
}

function row(label, value) {
  if (value === undefined || value === null || value === "") return "";
  return "</br><b>" + label + " : </b>" + esc(value) + "</br>";
}

function finish(title, content) {
  var message = '<p style="text-align: center; font-family: -apple-system; font-size: large; font-weight: thin">' + content.replace(/\n/g, "</br>") + '</p>';
  $done({ title: title, htmlMessage: message });
}

function riskText(risk) {
  var r = String(risk || "").toLowerCase();
  if (r.indexOf("very high") !== -1) return "极高风险 🔴";
  if (r.indexOf("high") !== -1) return "高风险 🟠";
  if (r.indexOf("medium") !== -1) return "中风险 🟡";
  if (r.indexOf("low") !== -1) return "低风险 🟢";
  return "未知风险 ⚪";
}

function parseScam(html) {
  var score = null, risk = null, m;
  m = html.match(/"score"\s*:\s*"?([\d.]+)"?/);
  if (m) score = m[1];
  m = html.match(/"risk"\s*:\s*"([^"]+)"/);
  if (m) risk = m[1];
  if (score === null) {
    m = html.match(/Fraud Score[^0-9]*([\d.]+)/i);
    if (m) score = m[1];
  }
  return { score: score, risk: risk };
}

var geoUrl = "http://ip-api.com/json/?fields=status,message,query,country,countryCode,regionName,city,lat,lon,isp,org,as,mobile,proxy,hosting";
var req = { url: geoUrl, timeout: 10000 };
if (nodeName) req.node = nodeName;

$httpClient.get(req, function (error, response, data) {
  if (error || !data) {
    finish("IP 风险查询", "🔴 地理位置查询超时\n" +
      (nodeName ? "节点 ➟ " + esc(nodeName) : ""));
    return;
  }
  var geo;
  try { geo = JSON.parse(data); } catch (e) { geo = null; }
  if (!geo || geo.status !== "success") {
    finish("IP 风险查询", "🔴 查询失败" +
      (geo && geo.message ? "：" + esc(geo.message) : ""));
    return;
  }

  var html = "-------------------------------\n";
  html += row("远端 IP 地址", geo.query);
  html += row("远端 IP ASN", geo.as);
  html += row("ASN 所属机构", geo.org);
  html += row("远端 ISP", geo.isp);
  html += row("远端 IP 地区", (geo.country || "") + " " + flag(geo.countryCode) +
    (geo.regionName ? " / " + geo.regionName : ""));
  html += row("远端 IP 城市", geo.city);
  html += row("经纬度", (geo.lat != null && geo.lon != null) ? geo.lat + ", " + geo.lon : "");
  var tags = [];
  if (geo.mobile) tags.push("移动网络");
  if (geo.proxy) tags.push("代理/VPN");
  if (geo.hosting) tags.push("机房 IP");
  html += row("IP 类型", tags.length ? tags.join(" / ") : "住宅/普通宽带");

  var scamReq = {
    url: "https://scamalytics.com/ip/" + geo.query,
    timeout: 15000,
    headers: { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15" }
  };
  if (nodeName) scamReq.node = nodeName;

  $httpClient.get(scamReq, function (err2, resp2, scamData) {
    if (!err2 && scamData) {
      var s = parseScam(scamData);
      html += row("欺诈指数", s.score !== null ? s.score + " / 100" : "NA");
      html += row("风险等级", s.risk ? riskText(s.risk) : "未知风险 ⚪");
    } else {
      html += row("欺诈指数", "查询超时");
      html += row("风险等级", "未知风险 ⚪");
    }
    html += "------------------------------\n";
    if (nodeName) html += "节点 ➟ " + esc(nodeName);
    finish("IP 风险查询", html);
  });
});
