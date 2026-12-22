// Copyright (c) 2026 Henrik Juhl. All rights reserved.
namespace Club.Domain.Entities;

public sealed class Member : Entity<MemberId>, IAuditable
{
    public string Name { get; private set; }
    public Address Address { get; private set; }
    public MemberState State { get; private set; }
    public DateTime CreatedAt { get; private set; }
    public IReadOnlyCollection<IDomainEvent> DomainEvents { get; }

    public Result Suspend(SuspensionReason reason) => new Result();
}
