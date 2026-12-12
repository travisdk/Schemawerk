// Copyright (c) 2026 Henrik Juhl. All rights reserved.
namespace Club.Domain.Entities;

public sealed record BookingPlacedEvent(BookingId BookingId) : IDomainEvent
{
    public DateTime OccurredAt => DateTime.UtcNow;
}
