import styled from 'styled-components'

export type TabKey = 'Farming' | 'Support' | 'Others'

type Props = {
    className?: string,
    label: string,
    tabKey: TabKey,
    checked: boolean,
    active: boolean,
    onToggle: () => void,
    onSelect: () => void,
}

const Tab = ({ className, label, checked, active, onToggle, onSelect }: Props) => {
    return (
        <div className={[className, active ? `${className}--active` : ''].join(' ').trim()} onClick={onSelect}>
            <input
                type="checkbox"
                checked={checked}
                onClick={e => { e.stopPropagation(); onToggle() }}
                onChange={() => {}}
            />
            <span>{label}</span>
        </div>
    )
}

export default styled(Tab)`
    cursor: pointer;
    user-select: none;
    display: flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.25rem 0.75rem;
    border-radius: .25rem;
    color: hsl(0,0%,80%);
    background: hsla(203, 100%, 0%, .6);
    border: 1px solid hsl(0,0%,15%);
    transition: all .15s ease;

    & input {
        cursor: pointer;
        margin: 0;
    }

    &:hover {
        color: white;
        background: hsla(203, 100%, 25%, .6);
    }

    &--active {
        color: white;
        border: 1px solid white;
        background: hsla(203, 100%, 35%, .6);
    }
`
