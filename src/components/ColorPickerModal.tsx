import { useState, useRef, useEffect, useCallback } from 'react'
import { invoke } from '@tauri-apps/api'
import styled from 'styled-components'
import Modal from './Modal'

// Buff 区域常量（游戏画面绝对坐标）
const BUFF_X1 = 307, BUFF_Y1 = 75, BUFF_X2 = 495, BUFF_Y2 = 119
const BUFF_W = BUFF_X2 - BUFF_X1  // 188
const BUFF_H = BUFF_Y2 - BUFF_Y1  // 44
const GRID_COLS = 8, GRID_ROWS = 2, CELL_SIZE = 24, ICON_SIZE = 20
const ZOOM = 5

type PickResult = { color: [number, number, number], gridSlot: number }

type Props = {
    className?: string,
    isShowing: boolean,
    hide: () => void,
    onConfirm: (result: PickResult) => void,
}

/** 根据游戏画面坐标计算 Buff 网格槽位 (0-15)，若不在有效区域返回 null */
function calcGridSlot(imgX: number, imgY: number): number | null {
    if (imgX < BUFF_X1 || imgX >= BUFF_X2 || imgY < BUFF_Y1 || imgY >= BUFF_Y2) return null
    const col = Math.floor((imgX - BUFF_X1) / CELL_SIZE)
    const row = Math.floor((imgY - BUFF_Y1) / CELL_SIZE)
    if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return null
    return row * GRID_COLS + col
}

const ColorPickerModal = ({ className, isShowing, hide, onConfirm }: Props) => {
    const [imageSrc, setImageSrc] = useState<string | null>(null)
    const [pickedColor, setPickedColor] = useState<[number, number, number] | null>(null)
    const [pickedSlot, setPickedSlot] = useState<number | null>(null)
    const [hoverColor, setHoverColor] = useState<[number, number, number] | null>(null)
    const [hoverSlot, setHoverSlot] = useState<number | null>(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const imgRef = useRef<HTMLImageElement | null>(null)

    // 截图
    useEffect(() => {
        if (isShowing) {
            setLoading(true)
            setError(null)
            setImageSrc(null)
            setPickedColor(null)
            setPickedSlot(null)
            setHoverColor(null)
            setHoverSlot(null)
            invoke<string>('capture_game_window')
                .then((dataUrl) => {
                    setImageSrc(dataUrl)
                    setLoading(false)
                })
                .catch((err) => {
                    setError(String(err))
                    setLoading(false)
                })
        }
    }, [isShowing])

    // 只裁切 Buff 区域并 5 倍放大绘制
    const drawCanvas = useCallback((selectedSlot: number | null, highlightSlot: number | null) => {
        const canvas = canvasRef.current
        const img = imgRef.current
        if (!canvas || !img) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return

        // Canvas 内部分辨率 = Buff 区域原始大小
        canvas.width = BUFF_W
        canvas.height = BUFF_H
        ctx.imageSmoothingEnabled = false

        // 只绘制 Buff 区域（从全尺寸截图中裁切）
        ctx.drawImage(img, BUFF_X1, BUFF_Y1, BUFF_W, BUFF_H, 0, 0, BUFF_W, BUFF_H)

        // 绘制网格线
        ctx.strokeStyle = 'rgba(0, 255, 100, 0.4)'
        ctx.lineWidth = 1
        for (let c = 1; c < GRID_COLS; c++) {
            const x = c * CELL_SIZE
            ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, BUFF_H); ctx.stroke()
        }
        for (let r = 1; r < GRID_ROWS; r++) {
            const y = r * CELL_SIZE
            ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(BUFF_W, y); ctx.stroke()
        }

        // 高亮格子
        const drawSlotHighlight = (slot: number, color: string) => {
            const col = slot % GRID_COLS
            const row = Math.floor(slot / GRID_COLS)
            ctx.strokeStyle = color
            ctx.lineWidth = 2
            ctx.strokeRect(col * CELL_SIZE, row * CELL_SIZE, ICON_SIZE, ICON_SIZE)
        }

        if (highlightSlot !== null && highlightSlot !== selectedSlot) {
            drawSlotHighlight(highlightSlot, 'rgba(255, 255, 0, 0.8)')
        }
        if (selectedSlot !== null) {
            drawSlotHighlight(selectedSlot, 'rgba(255, 50, 50, 0.9)')
        }

        // 标注格子编号
        ctx.font = 'bold 9px monospace'
        ctx.fillStyle = 'rgba(255, 255, 255, 0.7)'
        for (let i = 0; i < GRID_COLS * GRID_ROWS; i++) {
            const col = i % GRID_COLS
            const row = Math.floor(i / GRID_COLS)
            ctx.fillText(String(i), col * CELL_SIZE + 2, row * CELL_SIZE + 10)
        }
    }, [])

    // 图片加载后绘制
    const handleImageLoad = useCallback((e: React.SyntheticEvent<HTMLImageElement>) => {
        imgRef.current = e.currentTarget
        drawCanvas(pickedSlot, hoverSlot)
    }, [drawCanvas, pickedSlot, hoverSlot])

    // 重绘
    useEffect(() => {
        if (imgRef.current) drawCanvas(pickedSlot, hoverSlot)
    }, [pickedSlot, drawCanvas, hoverSlot])

    /** 将 canvas 鼠标坐标转换为游戏画面坐标 */
    const toImageCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
        const canvas = canvasRef.current!
        const rect = canvas.getBoundingClientRect()
        // canvas 内部分辨率 = BUFF_W × BUFF_H，CSS 显示为 ZOOM 倍
        const scaleX = BUFF_W / rect.width
        const scaleY = BUFF_H / rect.height
        const canvasX = (e.clientX - rect.left) * scaleX
        const canvasY = (e.clientY - rect.top) * scaleY
        return {
            imgX: Math.floor(canvasX) + BUFF_X1,
            imgY: Math.floor(canvasY) + BUFF_Y1,
        }
    }

    // 点击取色
    const handleCanvasClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
        const canvas = canvasRef.current
        if (!canvas || !imgRef.current) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return

        const { imgX, imgY } = toImageCoords(e)
        const slot = calcGridSlot(imgX, imgY)
        if (slot === null) return

        // 从 canvas 读取像素（坐标为 canvas 内部坐标）
        const rect = canvas.getBoundingClientRect()
        const cx = Math.floor((e.clientX - rect.left) * BUFF_W / rect.width)
        const cy = Math.floor((e.clientY - rect.top) * BUFF_H / rect.height)
        const pixel = ctx.getImageData(cx, cy, 1, 1).data
        setPickedColor([pixel[0], pixel[1], pixel[2]])
        setPickedSlot(slot)
    }, [])

    // 鼠标移动实时预览
    const handleCanvasMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
        const canvas = canvasRef.current
        if (!canvas || !imgRef.current) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return

        const { imgX, imgY } = toImageCoords(e)
        const slot = calcGridSlot(imgX, imgY)
        if (slot === null) {
            setHoverColor(null)
            setHoverSlot(null)
            return
        }

        const rect = canvas.getBoundingClientRect()
        const cx = Math.floor((e.clientX - rect.left) * BUFF_W / rect.width)
        const cy = Math.floor((e.clientY - rect.top) * BUFF_H / rect.height)
        const pixel = ctx.getImageData(cx, cy, 1, 1).data
        setHoverColor([pixel[0], pixel[1], pixel[2]])
        setHoverSlot(slot)
    }, [])

    const handleConfirm = () => {
        if (pickedColor && pickedSlot !== null) {
            onConfirm({ color: pickedColor, gridSlot: pickedSlot })
            hide()
        }
    }

    return (
        <Modal
            isShowing={isShowing}
            hide={hide}
            title={<h4>从游戏画面取色 — Buff 栏区域（{ZOOM}× 放大）</h4>}
            body={
                <div className={className}>
                    {loading && <div className="status">正在截取游戏画面...</div>}
                    {error && <div className="status error">{error}</div>}
                    {imageSrc && (
                        <>
                            <div className="canvas-wrapper">
                                <img
                                    src={imageSrc}
                                    alt="游戏截图"
                                    style={{ display: 'none' }}
                                    onLoad={handleImageLoad}
                                />
                                <canvas
                                    ref={canvasRef}
                                    onClick={handleCanvasClick}
                                    onMouseMove={handleCanvasMove}
                                    onMouseLeave={() => { setHoverColor(null); setHoverSlot(null) }}
                                />
                            </div>
                            <div className="color-bar">
                                <div className="color-preview-row">
                                    <span className="row-label">已选取：</span>
                                    <div
                                        className="color-swatch"
                                        style={{
                                            background: pickedColor
                                                ? `rgb(${pickedColor[0]},${pickedColor[1]},${pickedColor[2]})`
                                                : '#333'
                                        }}
                                    />
                                    <span className="color-text">
                                        {pickedColor
                                            ? `R:${pickedColor[0]} G:${pickedColor[1]} B:${pickedColor[2]}`
                                            : '未选取'}
                                    </span>
                                    {pickedSlot !== null && (
                                        <span className="slot-badge">格子 #{pickedSlot}</span>
                                    )}
                                </div>
                                <div className="color-preview-row">
                                    <span className="row-label">鼠标处：</span>
                                    <div
                                        className="color-swatch"
                                        style={{
                                            background: hoverColor
                                                ? `rgb(${hoverColor[0]},${hoverColor[1]},${hoverColor[2]})`
                                                : '#222'
                                        }}
                                    />
                                    <span className="color-text">
                                        {hoverColor
                                            ? `R:${hoverColor[0]} G:${hoverColor[1]} B:${hoverColor[2]}`
                                            : '— — —'}
                                    </span>
                                    {hoverSlot !== null ? (
                                        <span className="slot-badge dim">格子 #{hoverSlot}</span>
                                    ) : (
                                        <span className="slot-badge dim">格子 #-</span>
                                    )}
                                </div>
                                <div className="btn-row">
                                    <button className="btn-confirm" onClick={handleConfirm} disabled={!pickedColor}>
                                        确认
                                    </button>
                                    <button className="btn-cancel" onClick={hide}>
                                        取消
                                    </button>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            }
        />
    )
}

export default styled(ColorPickerModal)`
    .status {
        text-align: center;
        padding: 2rem;
        color: #ccc;
        &.error { color: #f66; }
    }

    .canvas-wrapper {
        position: relative;
        width: 100%;
        overflow: auto;
        border: 2px solid rgba(0, 255, 100, 0.5);
        border-radius: 4px;
        background: #111;

        canvas {
            display: block;
            /* 5 倍放大：188×44 → 940×220 CSS 像素 */
            width: ${BUFF_W * ZOOM}px;
            height: ${BUFF_H * ZOOM}px;
            cursor: crosshair;
            image-rendering: pixelated;
            image-rendering: crisp-edges;
        }
    }

    .color-bar {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        margin-top: 0.75rem;
        padding: 0.5rem 0.75rem;
        background: rgba(0,0,0,0.3);
        border-radius: 4px;
    }

    .color-preview-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        font-size: 0.85rem;
        color: #ddd;
    }

    .row-label {
        flex-shrink: 0;
        width: 4rem;
        color: #aaa;
    }

    .color-swatch {
        width: 28px;
        height: 28px;
        border-radius: 4px;
        border: 2px solid #666;
        flex-shrink: 0;
    }

    .color-text {
        font-family: monospace;
        white-space: nowrap;
    }

    .slot-badge {
        background: #4a90d9;
        color: white;
        padding: 0.15rem 0.5rem;
        border-radius: 10px;
        font-size: 0.75rem;
        font-weight: bold;
        &.dim { background: #555; }
    }

    .btn-row {
        display: flex;
        gap: 0.5rem;
        justify-content: flex-end;
    }

    .btn-confirm, .btn-cancel {
        padding: 0.4rem 1rem;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        font-size: 0.85rem;
    }

    .btn-confirm {
        background: #4CAF50;
        color: white;
        &:disabled { background: #555; cursor: not-allowed; }
    }

    .btn-cancel {
        background: #666;
        color: white;
    }
`
