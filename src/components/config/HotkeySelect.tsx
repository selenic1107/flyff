import styled from 'styled-components'
import { buildHotkeyOptions, OFF } from './hotkey'

type Props = {
    className?: string,
    /** 当前选中的槽位索引（0-19），OFF(-1) 表示"关闭" */
    value: number,
    /** 已被其他行占用、需要置灰禁用的槽位索引 */
    occupied?: number[],
    onChange: (slotIndex: number) => void,
}

const OPTIONS = buildHotkeyOptions()

const HotkeySelect = ({ className, value, occupied = [], onChange }: Props) => {
    return (
        <div className={className}>
            <select
                value={value}
                onChange={e => onChange(parseInt(e.target.value, 10))}
            >
                {OPTIONS.map(opt => (
                    <option
                        key={opt.value}
                        value={opt.value}
                        disabled={opt.value !== OFF && opt.value !== value && occupied.includes(opt.value)}
                    >
                        {opt.label}
                    </option>
                ))}
            </select>
        </div>
    )
}

export default styled(HotkeySelect)`
    display: flex;
    align-items: center;

    & select {
        all: unset;
        cursor: pointer;
        background: hsla(0,0%,0%,.75);
        border: 2px solid hsla(0,0%,0%,.75);
        border-radius: .25rem;
        color: white;
        padding: .1rem .35rem;
        min-width: 3.5rem;
        text-align: center;
    }

    & option {
        color: black;
    }

    & option:disabled {
        color: hsl(0,0%,55%);
    }
`
