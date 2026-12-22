// Copyright (c) 2026 Henrik Juhl. All rights reserved.
namespace Club.Domain.Entities;

public sealed class Booking : Entity<BookingId>
{
    public MemberId MemberId { get; private set; }
    public CleaningService Service { get; private set; }
}
