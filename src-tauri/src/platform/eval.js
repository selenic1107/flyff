const client = document.querySelector('canvas')
const input = document.querySelector('input')
const DEBUG = false && $env.DEBUG
function addTargetMarker(color = 'red', x = 0, y = 0,) {
    if (!DEBUG) return
    const targetMarker = document.createElement('div')
    const targetMarkerStyle = `position: fixed; width: 2px; height: 2px; background-color: ${color}; border-radius: 50%;z-index: 9999;left: ${x}px;top: ${y}px;`
    targetMarker.style = targetMarkerStyle
    document.body.appendChild(targetMarker)

    setTimeout(() => {
        targetMarker.remove()
    }, 1000)
}

function isMob() {
    return document.body.style.cursor.indexOf('curattack') > 0
}
function dispatchEvent(event) {
    return client.dispatchEvent(event)
}

function after(duration = 0, callback) {
    setTimeout(callback, duration)
}

let checkMobTimeout = null;
function mouseEvent(type, x, y, { checkMob = false, delay = 50, duration } = {}) {
    if (checkMobTimeout) {

        clearTimeout(checkMobTimeout)
        checkMobTimeout = null
    }
    function waitDuration(type) {
        if (duration) {
            after(duration, () => {
                dispatchEvent(new MouseEvent(type ?? 'mouseup', { clientX: x, clientY: y }))
            })
        } else if (type) {
            dispatchEvent(new MouseEvent(type, { key }))
        }
    }
    switch (type) {
        case 'move':
            dispatchEvent(new MouseEvent('mousemove', { clientX: x, clientY: y }))
            break;
        case 'press':
            dispatchEvent(new MouseEvent('mousedown', { clientX: x, clientY: y }))
            waitDuration('mouseup')
            break;
        case 'hold':
            dispatchEvent(new MouseEvent('mousedown', { clientX: x, clientY: y }))
            waitDuration()
            break;
        case 'release':
            dispatchEvent(new MouseEvent('mouseup', { clientX: x, clientY: y }))
            break;
        case 'moveClick':
            dispatchEvent(new MouseEvent('mousemove', { clientX: x, clientY: y }))

            if (checkMob) {
                checkMobTimeout = setTimeout(() => {
                    if (isMob()) {
                        dispatchEvent(new MouseEvent('mousedown', { clientX: x, clientY: y }))
                        dispatchEvent(new MouseEvent('mouseup', { clientX: x, clientY: y }))
                        /* after(50, () => {
                            dispatchEvent(new MouseEvent('mousemove', { clientX: 0, clientY: 0 }))
                        }) */
                        addTargetMarker('green', x, y)
                    } else {
                        //dispatchEvent(new MouseEvent('mousemove', { clientX: 0, clientY: 0 }))
                        addTargetMarker('red', x, y)
                    }
                }, delay)
            } else if (!checkMob) {
                addTargetMarker('blue', x, y)
                dispatchEvent(new MouseEvent('mousedown', { clientX: x, clientY: y }))
                dispatchEvent(new MouseEvent('mouseup', { clientX: x, clientY: y }))
            }
            break;
    }
}
function keyboardEvent(keyMode, key, duration = null, modifiers = {}) {
    const eventInit = { key, ...modifiers }
    function waitDuration(type) {
        if (duration) {
            setTimeout(() => {
                dispatchEvent(new KeyboardEvent(type ?? 'keyup', eventInit))
            }, duration)
        } else if (type) {
            dispatchEvent(new KeyboardEvent(type, eventInit))
        }
    }
    switch (keyMode) {
        case 'press':
            dispatchEvent(new KeyboardEvent('keydown', eventInit))
            waitDuration('keyup')
            break;
        case 'hold':
            dispatchEvent(new KeyboardEvent('keydown', eventInit))
            waitDuration()
            break;
        case 'release':
            dispatchEvent(new KeyboardEvent('keyup', eventInit))
            break;

    }
}

function sendSlot(slotBarIndex, slotIndex) {
    keyboardEvent('press', `F${slotBarIndex + 1}`)
    if (slotIndex >= 10) {
        // Row 2: Alt+1~Alt+0 (slotIndex 10-19 → keys 0-9 with Alt modifier)
        const key = (slotIndex - 9) % 10
        keyboardEvent('hold', 'Alt')
        keyboardEvent('press', String(key))
        keyboardEvent('release', 'Alt')
    } else {
        // Row 1: keys 1~0 (slotIndex 0-8 → keys 1-9, slotIndex 9 → key 0)
        const key = (slotIndex + 1) % 10
        keyboardEvent('press', String(key))
    }
}

function setInputChat(text) {
    input.value = text
    input.select()
}

// ===== Buff 检测可视化 Overlay =====
function updateBuffOverlay(buffs) {
    let container = document.getElementById('__buff_overlay__')
    if (!container) {
        container = document.createElement('div')
        container.id = '__buff_overlay__'
        container.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:9999;'
        document.body.appendChild(container)
    }
    container.innerHTML = ''
    if (!buffs || buffs.length === 0) return

    for (const b of buffs) {
        const col = b.grid_slot % 8
        const row = Math.floor(b.grid_slot / 8)
        const x = 307 + col * 24
        const y = 75 + row * 24

        // 矩形选中框
        const rect = document.createElement('div')
        rect.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:20px;height:20px;border:2px solid ${b.color || '#00ff66'};box-shadow:0 0 6px ${b.color || '#00ff66'};box-sizing:border-box;`
        container.appendChild(rect)

        // 按键标签（图标下方 48px）
        const label = document.createElement('div')
        label.style.cssText = `position:absolute;left:${x - 6}px;top:${y + 48}px;font:bold 11px monospace;color:#fff;background:rgba(0,0,0,0.75);padding:1px 5px;border-radius:3px;border:1px solid ${b.color || '#00ff66'};white-space:nowrap;`
        label.textContent = b.key_label
        container.appendChild(label)
    }
}

function clearBuffOverlay() {
    const c = document.getElementById('__buff_overlay__')
    if (c) c.innerHTML = ''
}
