// Copyright (c) 2026 Henrik Juhl. All rights reserved.
namespace Club.Domain.Events;

public sealed class MemberSuspended : DomainEvent
{
    public MemberId MemberId { get; init; }
    public SuspensionKind Kind { get; init; }
}

public enum SuspensionKind { Temporary, Permanent }
