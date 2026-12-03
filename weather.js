'use strict';

(() => {
  const section = byId('weather');
  const box = byId('weather-body');
  let dateLoaded, busy = false;
  function forecastLabel(code) {
    if (code === 0) return '晴天';
    if ([1,2,3].includes(code)) return ['','晴時多雲','局部多雲','陰天'][code];
    if ([45,48].includes(code)) return '有霧';
    if ([51,53,55,56,57].includes(code)) return '毛毛雨';
    if ([61,63,65,66,67].includes(code)) return '有雨';
    if ([71,73,75,77,85,86].includes(code)) return '降雪';
    if ([80,81,82].includes(code)) return '陣雨';
    if ([95,96,99].includes(code)) return '雷雨';
    return '天氣狀況待更新';
  }
  function sourceLink(label,url) {
    const link = element('a','map-link',label + ' ↗');
    link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
    return link;
  }
  async function loadForecast(force = false) {
    const today = localTime().date;
    if (!section.open || busy || (!force && dateLoaded === today)) return;
    dateLoaded = today; busy = true;
    const offset = day => (Date.parse(day.date + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000;
    const dates = trip.days.filter(day => offset(day) >= 0 && offset(day) < 16);
    box.replaceChildren();
    const entries = guide.weather.map(region => {
      const card = element('section', 'forecast');
      card.append(element('h3', '', region.name));
      const lines = trip.days.map(day => {
        const line = element('p', '', day.label + ' · ' + (offset(day) < 0 ? '活動日期已過，預報已結束' :
          offset(day) >= 16 ? '活動日期尚未開放天氣預報' : '查詢預報中…'));
        card.append(line); return line;
      });
      card.append(sourceLink('中央氣象署鄉鎮預報', region.official));
      box.append(card);
      return {card,lines};
    });
    try {
      if (!dates.length) return;
      const coords = guide.weather.map(region => trip.places[region.place].coords);
      const query = new URLSearchParams({latitude:coords.map(c=>c[0]).join(','),longitude:coords.map(c=>c[1]).join(','),
        timezone:'Asia/Taipei',start_date:dates[0].date,end_date:dates[dates.length-1].date,
        daily:'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'});
      const results = await fetchJSON('https://api.open-meteo.com/v1/forecast?' + query);
      if (!Array.isArray(results) || results.length !== entries.length) throw new Error('weather');
      entries.forEach(({card,lines},i) => {
        const days = results[i].daily;
        trip.days.forEach((day,j) => {
          if (!dates.includes(day)) return;
          const row = days?.time?.indexOf(day.date) ?? -1;
          const hi = days?.temperature_2m_max?.[row], lo = days?.temperature_2m_min?.[row];
          const rain = days?.precipitation_probability_max?.[row];
          if (!Number.isFinite(hi) || !Number.isFinite(lo)) { lines[j].textContent = day.label + ' · 預報資料待更新'; return; }
          lines[j].textContent = day.label + ' · ' + forecastLabel(days.weather_code?.[row]) +
            ' · ' + lo + '～' + hi + '°C' + (validAmount(rain) ? ' · 降雨 ' + rain + '%' : '') +
            (rain >= 50 ? '，建議備雨具。' : '') + (lo <= 15 ? '，早晚建議加外套。' : '');
        });
        const stamp = localTime();
        card.append(element('small', '', '資料查詢更新 ' + stamp.date + ' ' + stamp.time + '（台灣時間）'));
      });
      box.append(sourceLink('預報來源 Open-Meteo','https://open-meteo.com/'));
    } catch {
      entries.forEach(({lines}) => trip.days.forEach((day,index) => {
        if (dates.includes(day)) lines[index].textContent = day.label + ' · 天氣服務暫時無法使用，可查中央氣象署。';
      }));
      box.append(actionButton('重新查詢天氣', () => loadForecast(true)));
    } finally { busy = false; }
  }
  section.addEventListener('toggle', () => loadForecast());
  if (section.open) loadForecast();
  document.addEventListener('tripclock', () => loadForecast());
})();
