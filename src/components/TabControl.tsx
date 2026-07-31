import React from 'react'
import styled from 'styled-components'

type Props = React.PropsWithChildren<{
    className?: string,
}>

const TabControl = ({ className, children }: Props) => {
    return (
        <div className={className}>
            {children}
        </div>
    )
}

export default styled(TabControl)`
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    padding: 0;
`
