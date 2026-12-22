// Copyright (c) 2026 Henrik Juhl. All rights reserved.
namespace Club.Domain.Primitives;

public abstract class DomainEvent : IDomainEvent
{
    public DateTime OccurredAt { get; init; }
}
