'use strict';

// Publishable application identifier. No invitation or privileged key is shipped.
class FleetSync {
  static host = 'mbehqoyzkbuahimigywg.supabase.co';
  static key = 'sb_publishable_vC0W9Y_9TxATub9yjWenfA__SFJ9_jn';

  constructor(refresh, change) {
    this.refresh = refresh;
    this.change = change;
    this.tab = crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)),
      (b,i)=>([4,6,8,10].includes(i)?'-':'')+b.toString(16).padStart(2,'0')).join('');
  }

  async request(device, op, data) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 11000);
    try {
      const response = await fetch('https://' + FleetSync.host + '/rest/v1/rpc/trip_fleet', {
        method:'POST', headers:{'Content-Type':'application/json', apikey:FleetSync.key},
        body: JSON.stringify({device, op, data:{...data,tab:this.tab}}),
        referrerPolicy:'no-referrer', cache:'no-store', credentials:'omit', redirect:'error',
        signal:abort.signal, keepalive:op === 'stop' || op === 'logout'
      });
      if (!response.ok) throw Error('sync');
      return await response.json();
    } finally { clearTimeout(timer); }
  }

  // Supabase Realtime protocol v1. A broadcast is only a hint to re-read over
  // HTTPS. Never trust a message to carry positions, credentials or commands.
  connect(topic) {
    if (this.topic === topic) return;
    this.disconnect();
    this.topic = topic;
    this.delay = 2000;
    this.join();
  }

  join() {
    if (!this.topic) return;
    this.change(false);
    const channel = 'realtime:' + this.topic;
    let ws, lastReply = Date.now(), ref = 0;
    const drop = () => {
      if (this.socket !== ws) return;
      clearInterval(this.heartbeat);
      this.socket = null;
      ws?.close();
      this.change(false);
      this.retry = setTimeout(() => this.join(), this.delay);
      this.delay = Math.min(60000, this.delay * 2);
    };
    const send = (topic, event, payload) => {
      if (ws.readyState === 1) ws.send(JSON.stringify({topic, event, payload, ref:String(++ref)}));
    };
    try {
      ws = new WebSocket('wss://' + FleetSync.host + '/realtime/v1/websocket?apikey=' + FleetSync.key + '&vsn=1.0.0');
    } catch { this.socket = undefined; drop(); return; }
    this.socket = ws;
    ws.onopen = () => send(channel, 'phx_join', {config:{
      broadcast:{ack:false,self:false}, presence:{enabled:false}, postgres_changes:[], private:false
    }});
    this.heartbeat = setInterval(() => {
      if (Date.now() - lastReply > 41000) drop();
      else send('phoenix','heartbeat',{});
    }, 20000);
    ws.onclose = ws.onerror = drop;
    ws.onmessage = message => {
      if (ws !== this.socket) return;
      let packet;
      try { packet = JSON.parse(message.data); } catch { return; }
      if (packet.event === 'phx_reply') {
        if (packet.payload?.status !== 'ok') return drop();
        lastReply = Date.now();
        if (packet.ref === '1') {
          this.delay = 2000;
          this.change(true);
          this.refresh();
        }
      } else if (packet.event === 'phx_error' || packet.event === 'phx_close') drop();
      else if (packet.topic === channel && packet.event === 'broadcast' && packet.payload?.event === 'refresh') {
        this.refresh();
      }
    };
  }

  disconnect() {
    clearTimeout(this.retry);
    clearInterval(this.heartbeat);
    this.topic = null;
    const ws = this.socket;
    this.socket = null;
    ws?.close();
  }
}
