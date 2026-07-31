import { PropsWithChildren, useState } from 'react'
import styled from 'styled-components'

type Props = PropsWithChildren<{
    className?: string,
    title: string,
    defaultOpen?: boolean,
}>

const CollapsibleSection = ({ className, title, defaultOpen = false, children }: Props) => {
    const [open, setOpen] = useState(defaultOpen)
    return (
        <div className={className}>
            <div className="header" onClick={() => setOpen(v => !v)}>
                <span className="title">{title}</span>
                <span className={`arrow ${open ? 'open' : ''}`}>⌄</span>
            </div>
            {open && <div className="body">{children}</div>}
        </div>
    )
}

export default styled(CollapsibleSection)`
    width: 100%;
    margin-bottom: 0.35rem;
    border-radius: 0.25rem;
    overflow: hidden;
    box-shadow: 0 .1rem .1rem 0 hsla(0,0%,0%,1);

    & .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0.25rem 0.6rem;
        cursor: pointer;
        user-select: none;
        color: white;
        background: linear-gradient(90deg, hsla(190, 80%, 30%, .9), hsla(160, 70%, 30%, .9));
        font-weight: 600;

        &:hover {
            background: linear-gradient(90deg, hsla(190, 80%, 38%, .95), hsla(160, 70%, 38%, .95));
        }
    }

    & .arrow {
        transition: transform .15s linear;
        transform: rotate(-90deg);
        &.open {
            transform: rotate(0deg);
        }
    }

    & .body {
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
        padding: 0.4rem 0.5rem;
        background: hsla(203, 100%, 0%, .75);
        backdrop-filter: blur(.5rem);
    }
`
