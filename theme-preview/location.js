const mapOrigin = 'https://www.amap.com';
const pickerOrigin = 'https://m.amap.com';

function pickerUrl() {
  try {
    const url = new URL(import.meta.env.VITE_AMAP_PICKER_URL);
    if (url.origin === pickerOrigin && url.pathname === '/picker/' && url.searchParams.has('key')) return url;
  } catch {
    return null;
  }
  return null;
}

export function mountLocation(fields, form, state) {
  const picker = pickerUrl();
  fields.innerHTML = `<div class="location-map-fields">
    <div class="location-search">
      <label>地点名称<input name="location" maxlength="60" required placeholder="搜索地点名称"></label>
      <button type="button" class="button" ${picker ? 'hidden' : ''}>在地图搜索</button>
    </div>
    <iframe class="location-map" title="高德地图" allow="geolocation 'none'"></iframe>
    <div class="map-hint">
      <span>${picker ? '在地图中选点后，核对名称和地址。' : '在地图查看位置后，核对地点和地址，再确认。'}</span>
      <a target="_blank" rel="noopener noreferrer">在高德打开</a>
    </div>
    <label>详细地址（可选）<input name="address" maxlength="120" placeholder="填写街道、门牌号等"></label>
  </div>`;
  const location = form.elements.location;
  const address = form.elements.address;
  const frame = fields.querySelector('iframe');
  const link = fields.querySelector('a');
  location.value = state.location;
  address.value = state.address;

  function updateLink() {
    const keyword = location.value.trim();
    if (keyword) link.href = 'https://uri.amap.com/search?' + new URLSearchParams({keyword, view:'map', callnative:'0'});
  }
  function search() {
    const keyword = location.value.trim();
    if (!keyword) {
      location.value = '';
      location.reportValidity();
      return;
    }
    updateLink();
    frame.src = mapOrigin + '/ssr/embed/search?' + new URLSearchParams({keyword, platform:'pc'});
  }
  function receive(event) {
    if (event.origin !== pickerOrigin || event.source !== frame.contentWindow) return;
    const {name, address: selectedAddress} = event.data ?? {};
    if (typeof name !== 'string' || !name.trim()) return;
    location.value = name.trim().slice(0, 60);
    address.value = typeof selectedAddress === 'string' ? selectedAddress.trim().slice(0, 120) : '';
    updateLink();
  }

  location.addEventListener('input', updateLink);
  if (picker) {
    frame.addEventListener('load', () => frame.contentWindow?.postMessage('hello', pickerOrigin));
    window.addEventListener('message', receive);
    frame.src = picker.href;
    updateLink();
  } else {
    fields.querySelector('.location-search button').addEventListener('click', search);
    location.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      search();
    });
    search();
  }
  return () => window.removeEventListener('message', receive);
}
