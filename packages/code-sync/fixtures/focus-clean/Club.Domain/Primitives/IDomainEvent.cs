// Copyright (c) 2026 Henrik Juhl. All rights reserved.
namespace Club.Domain.Primitives;

public interface IDomainEvent : INotification
{
    DateTime OccurredAt { get; }
}
