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
function updateBuffOverlay(data) {
    let container = document.getElementById('__buff_overlay__')
    if (!container) {
        container = document.createElement('div')
        container.id = '__buff_overlay__'
        container.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:9999;'
        document.body.appendChild(container)
    }
    container.innerHTML = ''
    if (!data) return

    // 兼容旧格式（数组）和新格式（对象）
    const buffs = Array.isArray(data) ? data : (data.buffs || [])
    const buffCount = Array.isArray(data) ? buffs.length : (data.buff_count || 0)
    const buffAreaX = data.buff_area_x
    const buffAreaY = data.buff_area_y

    if (buffs.length === 0) return

    for (const b of buffs) {
        const cx = b.icon_cx
        const cy = b.icon_cy
        if (cx == null || cy == null) continue

        // 以图标为中心画 22x22 紫色矩形框（2px 边框）
        const rect = document.createElement('div')
        rect.style.cssText = `position:absolute;left:${cx - 11}px;top:${cy - 11}px;width:22px;height:22px;border:2px solid #a020f0;box-sizing:border-box;`
        container.appendChild(rect)

        // 按键标签：图标下边缘 + 48px
        const labelTop = cy + 10 + 48
        const label = document.createElement('div')
        label.style.cssText = `position:absolute;left:${cx - 12}px;top:${labelTop}px;max-width:24px;font:bold 9px monospace;color:#fff;background:rgba(0,0,0,0.75);padding:1px 2px;border-radius:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:center;`
        label.textContent = b.key_label
        container.appendChild(label)
    }

    // Buff 计数标签：显示在 Buff 区域起点左侧
    if (buffAreaX != null && buffAreaY != null) {
        const countLabel = document.createElement('div')
        countLabel.style.cssText = `position:absolute;left:${buffAreaX - 30}px;top:${buffAreaY}px;font:bold 14px monospace;color:#fff;background:rgba(128,0,128,0.9);padding:2px 6px;border-radius:3px;`
        countLabel.textContent = buffCount
        container.appendChild(countLabel)
    }
}

function clearBuffOverlay() {
    const c = document.getElementById('__buff_overlay__')
    if (c) c.innerHTML = ''
}

// ===== Buff 区域边界可视化 =====
function showBuffArea(baseX, baseY) {
    baseX = baseX || 306;
    baseY = baseY || 74;
    let container = document.getElementById('__buff_area_debug__')
    if (!container) {
        container = document.createElement('div')
        container.id = '__buff_area_debug__'
        container.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:9998;'
        document.body.appendChild(container)
    }
    container.innerHTML = ''

    // Buff 区域矩形框
    const rect = document.createElement('div')
    rect.style.cssText = `position:absolute;left:${baseX}px;top:${baseY}px;width:188px;height:44px;border:1px dashed #ff0;box-sizing:border-box;`
    container.appendChild(rect)

    // 起点标记
    const startMarker = document.createElement('div')
    startMarker.style.cssText = `position:absolute;left:${baseX}px;top:${baseY}px;width:1px;height:1px;background:#f00;`
    container.appendChild(startMarker)

    // 起点坐标标签
    const startLabel = document.createElement('div')
    startLabel.style.cssText = `position:absolute;left:${baseX + 8}px;top:${baseY - 10}px;font:bold 10px monospace;color:#fff;background:rgba(255,0,0,0.8);padding:1px 4px;border-radius:2px;white-space:nowrap;`
    startLabel.textContent = `(${baseX},${baseY})`
    container.appendChild(startLabel)

    // 网格线（2行×8列）
    for (let c = 1; c < 8; c++) {
        const line = document.createElement('div')
        const x = baseX + c * 24
        line.style.cssText = `position:absolute;left:${x}px;top:${baseY}px;width:1px;height:44px;background:rgba(255,255,0,0.3);`
        container.appendChild(line)
    }
    // 中间横线
    const hLine = document.createElement('div')
    hLine.style.cssText = `position:absolute;left:${baseX}px;top:${baseY + 24}px;width:188px;height:1px;background:rgba(255,255,0,0.3);`
    container.appendChild(hLine)

    // 格子编号
    for (let i = 0; i < 16; i++) {
        const col = i % 8
        const row = Math.floor(i / 8)
        const x = baseX + col * 24 + 2
        const y = baseY + row * 24 + 10
        const num = document.createElement('div')
        num.style.cssText = `position:absolute;left:${x}px;top:${y}px;font:8px monospace;color:rgba(255,255,255,0.5);`
        num.textContent = i
        container.appendChild(num)
    }
}

function hideBuffArea() {
    const c = document.getElementById('__buff_area_debug__')
    if (c) c.innerHTML = ''
}
